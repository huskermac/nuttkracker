/**
 * Framework-neutral database access, shared by the web app and the worker.
 * App code should import from "@/db/client" (web) or use this directly (worker).
 *
 * withHousehold() is the ONLY way to reach household data. It opens a
 * transaction and tags it with the household and member ids; Postgres
 * row-level security then limits every query in it to that household.
 */
import { Pool } from "pg";
import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as { appPool?: Pool; appDb?: Db };

/** Connection pool for the restricted nuttkracker_app role (subject to row-level security). */
export function appDb(): Db {
  if (!globalForDb.appDb) {
    const url = process.env.APP_DATABASE_URL;
    if (!url) throw new Error("APP_DATABASE_URL is not set");
    globalForDb.appPool = new Pool({ connectionString: url, max: 10 });
    globalForDb.appDb = drizzle(globalForDb.appPool, {
      schema,
      casing: "snake_case",
    });
  }
  return globalForDb.appDb;
}

export async function closeAppDb() {
  await globalForDb.appPool?.end();
  globalForDb.appPool = undefined;
  globalForDb.appDb = undefined;
}

export type HouseholdContext = { householdId: string; memberId?: string };

export async function withHousehold<T>(
  ctx: HouseholdContext,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return appDb().transaction(async (tx) => {
    // set_config(..., true) is local to this transaction and is released on
    // commit or rollback, so a pooled connection never carries one household's
    // context into another request.
    await tx.execute(sql`select set_config('app.household_id', ${ctx.householdId}, true),
                                set_config('app.member_id', ${ctx.memberId ?? ""}, true)`);
    return fn(tx);
  });
}

/** Household ids and time zones, for background jobs that loop over households. */
export async function listHouseholds(): Promise<
  { householdId: string; timeZone: string }[]
> {
  const res = await appDb().execute(
    sql`select household_id, time_zone from app_list_households()`,
  );
  return (res.rows as { household_id: string; time_zone: string }[]).map(
    (r) => ({
      householdId: r.household_id,
      timeZone: r.time_zone,
    }),
  );
}
