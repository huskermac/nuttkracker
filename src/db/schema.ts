/**
 * NuttKracker data model (see design doc, "Data model").
 *
 * Conventions:
 * - Every household-owned table has a household_id column. Postgres row-level
 *   security (migration 0001_rls) uses it to keep each household's rows invisible
 *   to every other household, as a second lock behind the app's own filtering.
 * - Money is stored as whole cents (integer). APR is stored as basis points
 *   (19.99% = 1999). Neither is ever a floating-point number.
 * - History is append-only: balances, payments and rate changes are dated rows,
 *   never overwritten, so reports can always be rebuilt.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
  bigserial,
} from "drizzle-orm/pg-core";

// ---------- enums ----------

export const accountType = pgEnum("account_type", [
  "credit_card",
  "mortgage",
  "home_equity_line",
  "auto_loan",
  "personal_loan",
  "student_loan",
  "medical_debt",
  "utility",
  "insurance",
  "phone_internet",
  "subscription",
  "other",
]);

export const paymentType = pgEnum("payment_type", [
  "fixed",
  "minimum",
  "variable",
]);
export const billingSchedule = pgEnum("billing_schedule", [
  "monthly",
  "quarterly",
  "semiannual",
  "annual",
]);
export const accountStatus = pgEnum("account_status", ["open", "closed"]);
export const billStatus = pgEnum("bill_status", [
  "upcoming",
  "due",
  "paid",
  "overdue",
  "skipped",
]);
export const balanceSource = pgEnum("balance_source", ["manual", "import"]);
export const ticklerStatus = pgEnum("tickler_status", [
  "pending",
  "delivered",
  "done",
  "cancelled",
]);
export const channel = pgEnum("notification_channel", ["sms", "email", "push"]);
export const notificationStatus = pgEnum("notification_status", [
  "scheduled",
  "sending",
  "sent",
  "delivered",
  "failed",
  "cancelled",
]);
export const memberRole = pgEnum("member_role", ["owner", "member"]);

// Shared column helpers
const id = () => uuid().primaryKey().defaultRandom();
const createdAt = () =>
  timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp({ withTimezone: true }).notNull().defaultNow();
const householdRef = () =>
  uuid()
    .notNull()
    .references(() => households.id, { onDelete: "restrict" })
    .default(sql`nullif(current_setting('app.household_id', true), '')::uuid`);

// ---------- household & members ----------

/** Household-wide defaults. Stored as JSON so new settings need no migration. */
export type HouseholdSettings = {
  reminderOffsetsDays: number[]; // e.g. [5, 1, 0]
  reminderTimeLocal: string; // "09:00"
  autopayAutoMarkPaid: boolean;
  quietHours: { start: string; end: string };
};

export const households = pgTable("household", {
  id: id(),
  name: text().notNull(),
  timeZone: text().notNull().default("America/Chicago"),
  settings: jsonb()
    .$type<HouseholdSettings>()
    .notNull()
    .default({
      reminderOffsetsDays: [5, 1, 0],
      reminderTimeLocal: "09:00",
      autopayAutoMarkPaid: true,
      quietHours: { start: "21:00", end: "08:00" },
    }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const members = pgTable(
  "member",
  {
    id: id(),
    householdId: householdRef(),
    clerkUserId: text().notNull(),
    role: memberRole().notNull().default("member"),
    displayName: text().notNull(),
    email: text().notNull(),
    /** E.164 format, e.g. +14025551234 */
    mobileNumber: text(),
    smsEnabled: boolean().notNull().default(false),
    /** When and how the member agreed to receive texts (carrier opt-in proof). */
    smsConsentAt: timestamp({ withTimezone: true }),
    smsConsentText: text(),
    smsOptedOutAt: timestamp({ withTimezone: true }),
    emailEnabled: boolean().notNull().default(true),
    /** Null means "use the household default". */
    reminderOffsetsDays: smallint().array(),
    reminderTimeLocal: time(),
    quietHoursStart: time(),
    quietHoursEnd: time(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("member_clerk_user_id_uq").on(t.clerkUserId),
    index("member_household_idx").on(t.householdId),
    check(
      "member_mobile_e164",
      sql`${t.mobileNumber} is null or ${t.mobileNumber} ~ '^\\+[1-9][0-9]{7,14}$'`,
    ),
    check(
      "member_sms_needs_consent",
      sql`not ${t.smsEnabled} or (${t.smsConsentAt} is not null and ${t.mobileNumber} is not null)`,
    ),
  ],
);

// ---------- payees & accounts ----------

export const payees = pgTable(
  "payee",
  {
    id: id(),
    householdId: householdRef(),
    name: text().notNull(),
    website: text(),
    phone: text(),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("payee_household_idx").on(t.householdId)],
);

export const accounts = pgTable(
  "account",
  {
    id: id(),
    householdId: householdRef(),
    payeeId: uuid()
      .notNull()
      .references(() => payees.id, { onDelete: "restrict" }),
    type: accountType().notNull(),
    nickname: text().notNull(),
    /** Last 4 digits only. Full account numbers are never stored. */
    last4: text(),
    creditLimitCents: integer(),
    aprBps: integer(),
    paymentType: paymentType().notNull().default("fixed"),
    expectedAmountCents: integer(),
    schedule: billingSchedule().notNull().default("monthly"),
    /** 1-31; 31 means "last day of the month" in shorter months. */
    dueDay: smallint().notNull(),
    /** For non-monthly schedules: the month (1-12) of the first due date in the cycle. */
    anchorMonth: smallint(),
    autopay: boolean().notNull().default(false),
    primaryMemberId: uuid()
      .notNull()
      .references(() => members.id, { onDelete: "restrict" }),
    /** Per-account override of the member's reminder offsets; null = inherit. */
    reminderOffsetsDays: smallint().array(),
    status: accountStatus().notNull().default("open"),
    openedOn: date(),
    closedOn: date(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("account_household_idx").on(t.householdId),
    index("account_payee_idx").on(t.payeeId),
    check(
      "account_last4",
      sql`${t.last4} is null or ${t.last4} ~ '^[0-9]{4}$'`,
    ),
    check("account_due_day", sql`${t.dueDay} between 1 and 31`),
    check(
      "account_anchor_month",
      sql`${t.anchorMonth} is null or ${t.anchorMonth} between 1 and 12`,
    ),
    check(
      "account_apr_range",
      sql`${t.aprBps} is null or ${t.aprBps} between 0 and 10000`,
    ),
    check(
      "account_amounts_nonneg",
      sql`coalesce(${t.creditLimitCents}, 0) >= 0 and coalesce(${t.expectedAmountCents}, 0) >= 0`,
    ),
  ],
);

// ---------- monthly activity ----------

export const billInstances = pgTable(
  "bill_instance",
  {
    id: id(),
    householdId: householdRef(),
    accountId: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    /** Billing period as YYYY-MM. */
    period: text().notNull(),
    dueDate: date().notNull(),
    expectedAmountCents: integer(),
    actualAmountCents: integer(),
    status: billStatus().notNull().default("upcoming"),
    autoMarkedPaid: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("bill_instance_account_period_uq").on(t.accountId, t.period),
    index("bill_instance_household_due_idx").on(t.householdId, t.dueDate),
    check(
      "bill_instance_period_fmt",
      sql`${t.period} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`,
    ),
  ],
);

export const payments = pgTable(
  "payment",
  {
    id: id(),
    householdId: householdRef(),
    billInstanceId: uuid()
      .notNull()
      .references(() => billInstances.id, { onDelete: "restrict" }),
    amountCents: integer().notNull(),
    paidOn: date().notNull(),
    paidByMemberId: uuid().references(() => members.id, {
      onDelete: "restrict",
    }),
    method: text(),
    confirmationNumber: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index("payment_bill_idx").on(t.billInstanceId),
    index("payment_household_idx").on(t.householdId),
    check("payment_amount_positive", sql`${t.amountCents} > 0`),
  ],
);

export const balanceSnapshots = pgTable(
  "balance_snapshot",
  {
    id: id(),
    householdId: householdRef(),
    accountId: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    asOf: date().notNull(),
    balanceCents: integer().notNull(),
    statementMinimumCents: integer(),
    source: balanceSource().notNull().default("manual"),
    createdAt: createdAt(),
  },
  (t) => [
    index("balance_snapshot_account_asof_idx").on(t.accountId, t.asOf),
    index("balance_snapshot_household_idx").on(t.householdId),
  ],
);

export const rateChanges = pgTable(
  "rate_change",
  {
    id: id(),
    householdId: householdRef(),
    accountId: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    effectiveOn: date().notNull(),
    aprBps: integer(),
    creditLimitCents: integer(),
    paymentAmountCents: integer(),
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index("rate_change_account_idx").on(t.accountId, t.effectiveOn),
    index("rate_change_household_idx").on(t.householdId),
  ],
);

// ---------- communication ----------

export const ticklers = pgTable(
  "tickler",
  {
    id: id(),
    householdId: householdRef(),
    fromMemberId: uuid()
      .notNull()
      .references(() => members.id, { onDelete: "restrict" }),
    toMemberId: uuid()
      .notNull()
      .references(() => members.id, { onDelete: "restrict" }),
    accountId: uuid().references(() => accounts.id, { onDelete: "restrict" }),
    billInstanceId: uuid().references(() => billInstances.id, {
      onDelete: "restrict",
    }),
    message: text().notNull(),
    deliverAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    status: ticklerStatus().notNull().default("pending"),
    doneAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("tickler_household_idx").on(t.householdId),
    index("tickler_to_status_idx").on(t.toMemberId, t.status),
  ],
);

/**
 * The outbox. One row per message to one person on one channel. A unique
 * dedupe key per (bill, reminder slot, member, channel) is what guarantees a
 * reminder is never sent twice, even if the scheduler runs twice.
 */
export const notifications = pgTable(
  "notification",
  {
    id: id(),
    householdId: householdRef(),
    memberId: uuid()
      .notNull()
      .references(() => members.id, { onDelete: "restrict" }),
    channel: channel().notNull(),
    billInstanceId: uuid().references(() => billInstances.id, {
      onDelete: "restrict",
    }),
    ticklerId: uuid().references(() => ticklers.id, { onDelete: "restrict" }),
    dedupeKey: text().notNull(),
    body: text().notNull(),
    scheduledFor: timestamp({ withTimezone: true }).notNull(),
    status: notificationStatus().notNull().default("scheduled"),
    attempts: smallint().notNull().default(0),
    sentAt: timestamp({ withTimezone: true }),
    deliveredAt: timestamp({ withTimezone: true }),
    provider: text(),
    providerMessageId: text(),
    lastError: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("notification_dedupe_uq").on(t.dedupeKey),
    index("notification_due_idx").on(t.status, t.scheduledFor),
    index("notification_household_idx").on(t.householdId),
    index("notification_provider_msg_idx").on(t.providerMessageId),
  ],
);

/**
 * Written by database triggers (migration 0001_rls), never by app code, so
 * no change can skip it. Actor comes from the app.member_id session setting.
 */
export const auditEvents = pgTable(
  "audit_event",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    householdId: uuid().notNull(),
    actorMemberId: uuid(),
    occurredAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    tableName: text().notNull(),
    rowId: text().notNull(),
    action: text().notNull(),
    before: jsonb(),
    after: jsonb(),
  },
  (t) => [
    index("audit_event_household_time_idx").on(t.householdId, t.occurredAt),
  ],
);
