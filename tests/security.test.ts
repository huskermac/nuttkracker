/**
 * Proves the database's own security rules, independently of app code:
 * household isolation, cross-household references, audit trail, and the
 * privileged sign-in functions. Runs against a real Postgres (DATABASE_URL
 * as owner, APP_DATABASE_URL as the restricted app role).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { eq, sql } from "drizzle-orm";
import { withHousehold, appDb } from "@/db/client";
import {
  accounts,
  auditEvents,
  households,
  members,
  payees,
} from "@/db/schema";

/** Drizzle wraps Postgres errors; check the underlying database message. */
async function expectDbError(p: Promise<unknown>, re: RegExp) {
  const err = await p.then(
    () => null,
    (e: unknown) => e as Error & { cause?: Error },
  );
  expect(err, "expected the database to refuse").not.toBeNull();
  expect(`${err!.message} ${err!.cause?.message ?? ""}`).toMatch(re);
}

const owner = new Client({ connectionString: process.env.DATABASE_URL });
const suffix = Math.random().toString(36).slice(2, 8);
let A: { householdId: string; memberId: string };
let B: { householdId: string; memberId: string };

async function createHousehold(name: string, clerk: string) {
  const res = await appDb().execute(
    sql`select * from app_create_household(${name}, 'America/Chicago', ${clerk}, ${name + " owner"}, ${clerk + "@example.com"})`,
  );
  const row = res.rows[0] as { member_id: string; household_id: string };
  return { householdId: row.household_id, memberId: row.member_id };
}

beforeAll(async () => {
  await owner.connect();
  A = await createHousehold("A-" + suffix, "user_a_" + suffix);
  B = await createHousehold("B-" + suffix, "user_b_" + suffix);
});

afterAll(async () => {
  await owner.end();
});

describe("household isolation (row-level security)", () => {
  it("sees nothing at all without a household context", async () => {
    const rows = await appDb().select().from(members);
    expect(rows).toHaveLength(0);
    expect(await appDb().select().from(households)).toHaveLength(0);
  });

  it("sees only its own household's rows", async () => {
    await withHousehold(B, (tx) =>
      tx.insert(payees).values({ name: "B bank" }),
    );
    const aPayees = await withHousehold(A, (tx) => tx.select().from(payees));
    expect(aPayees.find((p) => p.name === "B bank")).toBeUndefined();
    const bPayees = await withHousehold(B, (tx) => tx.select().from(payees));
    expect(bPayees.map((p) => p.name)).toContain("B bank");
  });

  it("fills household_id automatically from the context", async () => {
    const [p] = await withHousehold(A, (tx) =>
      tx.insert(payees).values({ name: "A bank" }).returning(),
    );
    expect(p.householdId).toBe(A.householdId);
  });

  it("refuses to write a row into another household", async () => {
    await expectDbError(
      withHousehold(A, (tx) =>
        tx
          .insert(payees)
          .values({ name: "sneaky", householdId: B.householdId }),
      ),
      /row-level security/,
    );
  });

  it("cannot update or delete another household's rows", async () => {
    const [bp] = await withHousehold(B, (tx) =>
      tx.insert(payees).values({ name: "B util" }).returning(),
    );
    const updated = await withHousehold(A, (tx) =>
      tx
        .update(payees)
        .set({ name: "hacked" })
        .where(eq(payees.id, bp.id))
        .returning(),
    );
    expect(updated).toHaveLength(0);
    const deleted = await withHousehold(A, (tx) =>
      tx.delete(payees).where(eq(payees.id, bp.id)).returning(),
    );
    expect(deleted).toHaveLength(0);
  });

  it("cannot point an account at another household's payee", async () => {
    const [bp] = await withHousehold(B, (tx) =>
      tx.insert(payees).values({ name: "B card co" }).returning(),
    );
    await expectDbError(
      withHousehold(A, (tx) =>
        tx.insert(accounts).values({
          payeeId: bp.id,
          type: "credit_card",
          nickname: "x",
          dueDay: 5,
          primaryMemberId: A.memberId,
        }),
      ),
      /foreign key/,
    );
  });

  it("does not leak context between pooled transactions", async () => {
    await withHousehold(A, (tx) => tx.select().from(payees));
    expect(await appDb().select().from(payees)).toHaveLength(0);
  });
});

describe("data rules", () => {
  it("rejects anything but 4 digits for last4", async () => {
    const [p] = await withHousehold(A, (tx) =>
      tx.insert(payees).values({ name: "Card" }).returning(),
    );
    await expectDbError(
      withHousehold(A, (tx) =>
        tx.insert(accounts).values({
          payeeId: p.id,
          type: "credit_card",
          nickname: "Visa",
          last4: "4111111111111111",
          dueDay: 12,
          primaryMemberId: A.memberId,
        }),
      ),
      /account_last4/,
    );
  });

  it("will not enable SMS without recorded consent", async () => {
    await expectDbError(
      withHousehold(A, (tx) =>
        tx
          .update(members)
          .set({ smsEnabled: true, mobileNumber: "+14025551234" })
          .where(eq(members.id, A.memberId)),
      ),
      /member_sms_needs_consent/,
    );
  });
});

describe("audit trail", () => {
  it("records who changed what, and the app cannot tamper with it", async () => {
    const [p] = await withHousehold(A, (tx) =>
      tx.insert(payees).values({ name: "Audit me" }).returning(),
    );
    await withHousehold(A, (tx) =>
      tx.update(payees).set({ name: "Audited" }).where(eq(payees.id, p.id)),
    );
    const events = await withHousehold(A, (tx) =>
      tx
        .select()
        .from(auditEvents)
        .where(eq(auditEvents.rowId, p.id))
        .orderBy(auditEvents.id),
    );
    expect(events.map((e) => e.action)).toEqual(["insert", "update"]);
    expect(events[1].actorMemberId).toBe(A.memberId);
    expect((events[1].before as { name: string }).name).toBe("Audit me");

    await expectDbError(
      withHousehold(A, (tx) => tx.delete(auditEvents)),
      /permission denied/,
    );
    const bView = await withHousehold(B, (tx) =>
      tx.select().from(auditEvents).where(eq(auditEvents.rowId, p.id)),
    );
    expect(bView).toHaveLength(0);
  });
});

describe("sign-in functions", () => {
  it("resolves a Clerk user to exactly their household", async () => {
    const res = await appDb().execute(
      sql`select * from app_resolve_member(${"user_a_" + suffix})`,
    );
    expect(res.rows[0]).toMatchObject({
      household_id: A.householdId,
      member_id: A.memberId,
    });
  });

  it("refuses to put one person in two households", async () => {
    await expectDbError(
      createHousehold("dup", "user_a_" + suffix),
      /already belongs/,
    );
    await expectDbError(
      appDb().execute(
        sql`select app_join_household(${B.householdId}, ${"user_a_" + suffix}, 'x', 'x@example.com')`,
      ),
      /already belongs/,
    );
  });

  it("lets an invited member join", async () => {
    const res = await appDb().execute(
      sql`select app_join_household(${A.householdId}, ${"user_a2_" + suffix}, 'Spouse', 'spouse@example.com') as id`,
    );
    const members2 = await withHousehold(A, (tx) => tx.select().from(members));
    expect(members2.map((m) => m.id)).toContain(
      (res.rows[0] as { id: string }).id,
    );
  });

  it("the app role cannot bypass row-level security", async () => {
    const r = await owner.query(
      "select rolsuper, rolbypassrls from pg_roles where rolname = 'nuttkracker_app'",
    );
    expect(r.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
  });
});
