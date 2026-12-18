CREATE TYPE "public"."account_status" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TYPE "public"."account_type" AS ENUM('credit_card', 'mortgage', 'home_equity_line', 'auto_loan', 'personal_loan', 'student_loan', 'medical_debt', 'utility', 'insurance', 'phone_internet', 'subscription', 'other');--> statement-breakpoint
CREATE TYPE "public"."balance_source" AS ENUM('manual', 'import');--> statement-breakpoint
CREATE TYPE "public"."bill_status" AS ENUM('upcoming', 'due', 'paid', 'overdue', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."billing_schedule" AS ENUM('monthly', 'quarterly', 'semiannual', 'annual');--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('sms', 'email', 'push');--> statement-breakpoint
CREATE TYPE "public"."member_role" AS ENUM('owner', 'member');--> statement-breakpoint
CREATE TYPE "public"."notification_status" AS ENUM('scheduled', 'sending', 'sent', 'delivered', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."payment_type" AS ENUM('fixed', 'minimum', 'variable');--> statement-breakpoint
CREATE TYPE "public"."tickler_status" AS ENUM('pending', 'delivered', 'done', 'cancelled');--> statement-breakpoint
CREATE TABLE "account" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid DEFAULT nullif(current_setting('app.household_id', true), '')::uuid NOT NULL,
	"payee_id" uuid NOT NULL,
	"type" "account_type" NOT NULL,
	"nickname" text NOT NULL,
	"last4" text,
	"credit_limit_cents" integer,
	"apr_bps" integer,
	"payment_type" "payment_type" DEFAULT 'fixed' NOT NULL,
	"expected_amount_cents" integer,
	"schedule" "billing_schedule" DEFAULT 'monthly' NOT NULL,
	"due_day" smallint NOT NULL,
	"anchor_month" smallint,
	"autopay" boolean DEFAULT false NOT NULL,
	"primary_member_id" uuid NOT NULL,
	"reminder_offsets_days" smallint[],
	"status" "account_status" DEFAULT 'open' NOT NULL,
	"opened_on" date,
	"closed_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_last4" CHECK ("account"."last4" is null or "account"."last4" ~ '^[0-9]{4}$'),
	CONSTRAINT "account_due_day" CHECK ("account"."due_day" between 1 and 31),
	CONSTRAINT "account_anchor_month" CHECK ("account"."anchor_month" is null or "account"."anchor_month" between 1 and 12),
	CONSTRAINT "account_apr_range" CHECK ("account"."apr_bps" is null or "account"."apr_bps" between 0 and 10000),
	CONSTRAINT "account_amounts_nonneg" CHECK (coalesce("account"."credit_limit_cents", 0) >= 0 and coalesce("account"."expected_amount_cents", 0) >= 0)
);
--> statement-breakpoint
CREATE TABLE "audit_event" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"household_id" uuid NOT NULL,
	"actor_member_id" uuid,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"table_name" text NOT NULL,
	"row_id" text NOT NULL,
	"action" text NOT NULL,
	"before" jsonb,
	"after" jsonb
);
--> statement-breakpoint
CREATE TABLE "balance_snapshot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid DEFAULT nullif(current_setting('app.household_id', true), '')::uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"as_of" date NOT NULL,
	"balance_cents" integer NOT NULL,
	"statement_minimum_cents" integer,
	"source" "balance_source" DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bill_instance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid DEFAULT nullif(current_setting('app.household_id', true), '')::uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"period" text NOT NULL,
	"due_date" date NOT NULL,
	"expected_amount_cents" integer,
	"actual_amount_cents" integer,
	"status" "bill_status" DEFAULT 'upcoming' NOT NULL,
	"auto_marked_paid" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bill_instance_period_fmt" CHECK ("bill_instance"."period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
CREATE TABLE "household" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"time_zone" text DEFAULT 'America/Chicago' NOT NULL,
	"settings" jsonb DEFAULT '{"reminderOffsetsDays":[5,1,0],"reminderTimeLocal":"09:00","autopayAutoMarkPaid":true,"quietHours":{"start":"21:00","end":"08:00"}}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid DEFAULT nullif(current_setting('app.household_id', true), '')::uuid NOT NULL,
	"clerk_user_id" text NOT NULL,
	"role" "member_role" DEFAULT 'member' NOT NULL,
	"display_name" text NOT NULL,
	"email" text NOT NULL,
	"mobile_number" text,
	"sms_enabled" boolean DEFAULT false NOT NULL,
	"sms_consent_at" timestamp with time zone,
	"sms_consent_text" text,
	"sms_opted_out_at" timestamp with time zone,
	"email_enabled" boolean DEFAULT true NOT NULL,
	"reminder_offsets_days" smallint[],
	"reminder_time_local" time,
	"quiet_hours_start" time,
	"quiet_hours_end" time,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_mobile_e164" CHECK ("member"."mobile_number" is null or "member"."mobile_number" ~ '^\+[1-9][0-9]{7,14}$'),
	CONSTRAINT "member_sms_needs_consent" CHECK (not "member"."sms_enabled" or ("member"."sms_consent_at" is not null and "member"."mobile_number" is not null))
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid DEFAULT nullif(current_setting('app.household_id', true), '')::uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"channel" "notification_channel" NOT NULL,
	"bill_instance_id" uuid,
	"tickler_id" uuid,
	"dedupe_key" text NOT NULL,
	"body" text NOT NULL,
	"scheduled_for" timestamp with time zone NOT NULL,
	"status" "notification_status" DEFAULT 'scheduled' NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"provider" text,
	"provider_message_id" text,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payee" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid DEFAULT nullif(current_setting('app.household_id', true), '')::uuid NOT NULL,
	"name" text NOT NULL,
	"website" text,
	"phone" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid DEFAULT nullif(current_setting('app.household_id', true), '')::uuid NOT NULL,
	"bill_instance_id" uuid NOT NULL,
	"amount_cents" integer NOT NULL,
	"paid_on" date NOT NULL,
	"paid_by_member_id" uuid,
	"method" text,
	"confirmation_number" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_amount_positive" CHECK ("payment"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "rate_change" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid DEFAULT nullif(current_setting('app.household_id', true), '')::uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"effective_on" date NOT NULL,
	"apr_bps" integer,
	"credit_limit_cents" integer,
	"payment_amount_cents" integer,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tickler" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid DEFAULT nullif(current_setting('app.household_id', true), '')::uuid NOT NULL,
	"from_member_id" uuid NOT NULL,
	"to_member_id" uuid NOT NULL,
	"account_id" uuid,
	"bill_instance_id" uuid,
	"message" text NOT NULL,
	"deliver_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" "tickler_status" DEFAULT 'pending' NOT NULL,
	"done_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_household_id_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."household"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_payee_id_payee_id_fk" FOREIGN KEY ("payee_id") REFERENCES "public"."payee"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_primary_member_id_member_id_fk" FOREIGN KEY ("primary_member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "balance_snapshot" ADD CONSTRAINT "balance_snapshot_household_id_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."household"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "balance_snapshot" ADD CONSTRAINT "balance_snapshot_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill_instance" ADD CONSTRAINT "bill_instance_household_id_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."household"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill_instance" ADD CONSTRAINT "bill_instance_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_household_id_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."household"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_household_id_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."household"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_bill_instance_id_bill_instance_id_fk" FOREIGN KEY ("bill_instance_id") REFERENCES "public"."bill_instance"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_tickler_id_tickler_id_fk" FOREIGN KEY ("tickler_id") REFERENCES "public"."tickler"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payee" ADD CONSTRAINT "payee_household_id_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."household"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_household_id_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."household"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_bill_instance_id_bill_instance_id_fk" FOREIGN KEY ("bill_instance_id") REFERENCES "public"."bill_instance"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_paid_by_member_id_member_id_fk" FOREIGN KEY ("paid_by_member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_change" ADD CONSTRAINT "rate_change_household_id_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."household"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_change" ADD CONSTRAINT "rate_change_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickler" ADD CONSTRAINT "tickler_household_id_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."household"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickler" ADD CONSTRAINT "tickler_from_member_id_member_id_fk" FOREIGN KEY ("from_member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickler" ADD CONSTRAINT "tickler_to_member_id_member_id_fk" FOREIGN KEY ("to_member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickler" ADD CONSTRAINT "tickler_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickler" ADD CONSTRAINT "tickler_bill_instance_id_bill_instance_id_fk" FOREIGN KEY ("bill_instance_id") REFERENCES "public"."bill_instance"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_household_idx" ON "account" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "account_payee_idx" ON "account" USING btree ("payee_id");--> statement-breakpoint
CREATE INDEX "audit_event_household_time_idx" ON "audit_event" USING btree ("household_id","occurred_at");--> statement-breakpoint
CREATE INDEX "balance_snapshot_account_asof_idx" ON "balance_snapshot" USING btree ("account_id","as_of");--> statement-breakpoint
CREATE INDEX "balance_snapshot_household_idx" ON "balance_snapshot" USING btree ("household_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bill_instance_account_period_uq" ON "bill_instance" USING btree ("account_id","period");--> statement-breakpoint
CREATE INDEX "bill_instance_household_due_idx" ON "bill_instance" USING btree ("household_id","due_date");--> statement-breakpoint
CREATE UNIQUE INDEX "member_clerk_user_id_uq" ON "member" USING btree ("clerk_user_id");--> statement-breakpoint
CREATE INDEX "member_household_idx" ON "member" USING btree ("household_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_dedupe_uq" ON "notification" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "notification_due_idx" ON "notification" USING btree ("status","scheduled_for");--> statement-breakpoint
CREATE INDEX "notification_household_idx" ON "notification" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "notification_provider_msg_idx" ON "notification" USING btree ("provider_message_id");--> statement-breakpoint
CREATE INDEX "payee_household_idx" ON "payee" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "payment_bill_idx" ON "payment" USING btree ("bill_instance_id");--> statement-breakpoint
CREATE INDEX "payment_household_idx" ON "payment" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "rate_change_account_idx" ON "rate_change" USING btree ("account_id","effective_on");--> statement-breakpoint
CREATE INDEX "rate_change_household_idx" ON "rate_change" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "tickler_household_idx" ON "tickler" USING btree ("household_id");--> statement-breakpoint
CREATE INDEX "tickler_to_status_idx" ON "tickler" USING btree ("to_member_id","status");