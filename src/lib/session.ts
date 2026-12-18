/**
 * Maps the signed-in Clerk user to a NuttKracker member and household.
 *
 * First sign-in rules:
 *  - The owner (OWNER_EMAIL, verified in Clerk) creates the household.
 *  - Anyone else must have accepted a Clerk invitation created from the
 *    Settings page; that invitation carries the household id in its public
 *    metadata, which Clerk copies onto the new user.
 *  - Everyone else is refused, even if they somehow got a Clerk account.
 */
import "server-only";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { appDb } from "@/db/client";

export type CurrentMember = {
  memberId: string;
  householdId: string;
  role: "owner" | "member";
  clerkUserId: string;
};

type ResolvedRow = {
  member_id: string;
  household_id: string;
  role: "owner" | "member";
};

async function resolve(clerkUserId: string): Promise<ResolvedRow | undefined> {
  const res = await appDb().execute(
    sql`select * from app_resolve_member(${clerkUserId})`,
  );
  return res.rows[0] as ResolvedRow | undefined;
}

export async function getCurrentMember(): Promise<CurrentMember> {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  let row = await resolve(userId);
  if (!row) {
    row = await onboard(userId);
    if (!row) redirect("/not-invited");
  }
  return {
    memberId: row.member_id,
    householdId: row.household_id,
    role: row.role,
    clerkUserId: userId,
  };
}

async function onboard(clerkUserId: string): Promise<ResolvedRow | undefined> {
  const user = await currentUser();
  if (!user) return undefined;
  const primary = user.primaryEmailAddress;
  if (!primary || primary.verification?.status !== "verified") return undefined;
  const email = primary.emailAddress.toLowerCase();
  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(" ") || email;

  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const invitedHousehold = (user.publicMetadata as { householdId?: unknown })
    ?.householdId;

  if (typeof invitedHousehold === "string") {
    await appDb().execute(
      sql`select app_join_household(${invitedHousehold}::uuid, ${clerkUserId}, ${displayName}, ${email})`,
    );
  } else if (ownerEmail && email === ownerEmail) {
    const tz = process.env.HOUSEHOLD_TIME_ZONE || "America/Chicago";
    await appDb().execute(
      sql`select * from app_create_household(${"Our household"}, ${tz}, ${clerkUserId}, ${displayName}, ${email})`,
    );
  } else {
    return undefined;
  }
  return resolve(clerkUserId);
}
