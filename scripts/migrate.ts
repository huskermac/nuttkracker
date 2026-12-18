/**
 * Applies database migrations, then makes sure the application role can log in.
 *
 * Runs as the database owner (DATABASE_URL). Railway runs this as the web
 * service's pre-deploy command, so a deploy never starts against an
 * out-of-date schema; if a migration fails, the deploy stops and the old
 * version keeps serving.
 */
import "dotenv/config";
import { Client } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

async function main() {
  const ownerUrl = process.env.DATABASE_URL;
  const appPassword = process.env.APP_DB_PASSWORD;
  if (!ownerUrl) throw new Error("DATABASE_URL is required");
  if (!appPassword || appPassword.length < 24) {
    throw new Error(
      "APP_DB_PASSWORD is required and must be at least 24 characters",
    );
  }

  const client = new Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    // Password is set here rather than in a migration so it never lands in git.
    const quoted = await client.query("SELECT quote_literal($1) AS pw", [
      appPassword,
    ]);
    await client.query(
      `ALTER ROLE nuttkracker_app WITH LOGIN PASSWORD ${quoted.rows[0].pw}`,
    );
    console.log("Migrations applied; nuttkracker_app login updated.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
