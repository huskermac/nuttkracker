/**
 * Connection string for the restricted nuttkracker_app role.
 *
 * In production there is no separate password to manage: it is derived from
 * the owner connection (DATABASE_URL) with HMAC-SHA256. Anyone able to read
 * DATABASE_URL already has full owner access, so deriving from it adds no
 * exposure, and when Railway rotates the owner password the next deploy's
 * migration step resets the app role's password to match.
 *
 * APP_DATABASE_URL, if set, overrides this (handy for local development).
 */
import { createHmac } from "node:crypto";

export const APP_ROLE = "nuttkracker_app";

export function deriveAppPassword(ownerUrl: string): string {
  const owner = new URL(ownerUrl);
  const ownerPassword = decodeURIComponent(owner.password);
  if (!ownerPassword) throw new Error("DATABASE_URL has no password to derive the app password from");
  return createHmac("sha256", ownerPassword).update(`${APP_ROLE}:v1`).digest("hex");
}

export function appRolePassword(): string {
  if (process.env.APP_DB_PASSWORD) return process.env.APP_DB_PASSWORD;
  const ownerUrl = process.env.DATABASE_URL;
  if (!ownerUrl) throw new Error("Set DATABASE_URL (or APP_DB_PASSWORD) for the app database role");
  return deriveAppPassword(ownerUrl);
}

export function appDatabaseUrl(): string {
  if (process.env.APP_DATABASE_URL) return process.env.APP_DATABASE_URL;
  const ownerUrl = process.env.DATABASE_URL;
  if (!ownerUrl) throw new Error("Set DATABASE_URL (or APP_DATABASE_URL) to reach the database");
  const url = new URL(ownerUrl);
  url.username = APP_ROLE;
  url.password = appRolePassword();
  return url.toString();
}
