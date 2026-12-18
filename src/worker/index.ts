/**
 * NuttKracker background worker (Railway service "worker").
 *
 * Uses pg-boss, a job queue stored in the same Postgres database, so a
 * reminder can never be lost between two systems. pg-boss's built-in cron
 * scheduler replaces a separate cron service: the schedule lives in the
 * database, and only one worker fires each tick even if several run.
 *
 * Phase 0: the queue, schedules and health signal are live; the reminder
 * scan walks households but has no bills to remind about yet (Phase 1).
 */
import "dotenv/config";
import { PgBoss } from "pg-boss";
import { closeAppDb, listHouseholds } from "@/db/core";

const QUEUES = {
  reminderScan: "reminder-scan",
  heartbeat: "heartbeat",
} as const;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required for the job queue");

  // pg-boss keeps its tables in its own "pgboss" schema, created on first start.
  const boss = new PgBoss({ connectionString: url, schema: "pgboss" });
  boss.on("error", (err) => console.error("[worker] pg-boss error", err));
  await boss.start();

  await boss.createQueue(`${QUEUES.reminderScan}-dlq`);
  await boss.createQueue(QUEUES.reminderScan, {
    policy: "singleton", // never two scans at once
    retryLimit: 3,
    retryDelay: 60,
    retryBackoff: true,
    deadLetter: `${QUEUES.reminderScan}-dlq`,
  });
  await boss.createQueue(QUEUES.heartbeat);

  // Every 15 minutes, as in the design doc's reminder flow.
  await boss.schedule(QUEUES.reminderScan, "*/15 * * * *", null, { tz: "UTC" });
  await boss.schedule(QUEUES.heartbeat, "0 * * * *", null, { tz: "UTC" });

  await boss.work(QUEUES.reminderScan, async () => {
    const households = await listHouseholds();
    // Phase 1: for each household, inside withHousehold(), find unpaid bills at
    // a reminder offset, write notification rows (deduped), then send them.
    console.log(
      `[worker] reminder-scan: ${households.length} household(s), nothing to send yet`,
    );
  });

  await boss.work(QUEUES.heartbeat, async () => {
    console.log(`[worker] heartbeat ${new Date().toISOString()}`);
  });

  console.log("[worker] started");

  const shutdown = async (signal: string) => {
    console.log(`[worker] ${signal} received, finishing active jobs`);
    await boss.stop({ graceful: true, timeout: 20_000 });
    await closeAppDb();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("[worker] failed to start", err);
  process.exit(1);
});
