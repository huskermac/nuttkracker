import { sql } from "drizzle-orm";
import { appDb } from "@/db/client";

// Railway's health check: a deploy only goes live once this answers 200,
// which proves the app started and can reach the database as its own role.
export async function GET() {
  try {
    await appDb().execute(sql`select 1`);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
