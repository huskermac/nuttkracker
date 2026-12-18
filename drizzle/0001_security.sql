-- NuttKracker security layer: roles, row-level security, cross-household
-- integrity, audit trail and updated_at maintenance.
--
-- How it works:
--  * The web app and worker connect as the "nuttkracker_app" role, which is NOT
--    the table owner and cannot bypass row-level security (RLS).
--  * Before touching data, the app opens a transaction and sets
--    app.household_id (and app.member_id) for that transaction only.
--  * Every household table has a policy: a row is visible/writable only when
--    its household_id equals app.household_id. With no setting, nothing is
--    visible. This is the second lock behind the app's own WHERE clauses.

-- ---------- application role ----------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nuttkracker_app') THEN
    CREATE ROLE nuttkracker_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;
--> statement-breakpoint

-- ---------- helper functions ----------
CREATE OR REPLACE FUNCTION app_current_household() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.household_id', true), '')::uuid
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_current_member() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.member_id', true), '')::uuid
$$;
--> statement-breakpoint

-- ---------- cross-household integrity ----------
-- Foreign keys are checked without RLS, so a plain FK would let a row in one
-- household point at another household's payee/account/member if someone knew
-- its id. Composite foreign keys on (household_id, id) make that impossible.
ALTER TABLE "member"        ADD CONSTRAINT member_household_id_uq        UNIQUE (household_id, id);
ALTER TABLE "payee"         ADD CONSTRAINT payee_household_id_uq         UNIQUE (household_id, id);
ALTER TABLE "account"       ADD CONSTRAINT account_household_id_uq       UNIQUE (household_id, id);
ALTER TABLE "bill_instance" ADD CONSTRAINT bill_instance_household_id_uq UNIQUE (household_id, id);
ALTER TABLE "tickler"       ADD CONSTRAINT tickler_household_id_uq       UNIQUE (household_id, id);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT account_payee_same_hh FOREIGN KEY (household_id, payee_id) REFERENCES "payee"(household_id, id);
ALTER TABLE "account" ADD CONSTRAINT account_primary_member_same_hh FOREIGN KEY (household_id, primary_member_id) REFERENCES "member"(household_id, id);
ALTER TABLE "bill_instance" ADD CONSTRAINT bill_instance_account_same_hh FOREIGN KEY (household_id, account_id) REFERENCES "account"(household_id, id);
ALTER TABLE "payment" ADD CONSTRAINT payment_bill_same_hh FOREIGN KEY (household_id, bill_instance_id) REFERENCES "bill_instance"(household_id, id);
ALTER TABLE "payment" ADD CONSTRAINT payment_member_same_hh FOREIGN KEY (household_id, paid_by_member_id) REFERENCES "member"(household_id, id);
ALTER TABLE "balance_snapshot" ADD CONSTRAINT balance_snapshot_account_same_hh FOREIGN KEY (household_id, account_id) REFERENCES "account"(household_id, id);
ALTER TABLE "rate_change" ADD CONSTRAINT rate_change_account_same_hh FOREIGN KEY (household_id, account_id) REFERENCES "account"(household_id, id);
ALTER TABLE "tickler" ADD CONSTRAINT tickler_from_same_hh FOREIGN KEY (household_id, from_member_id) REFERENCES "member"(household_id, id);
ALTER TABLE "tickler" ADD CONSTRAINT tickler_to_same_hh FOREIGN KEY (household_id, to_member_id) REFERENCES "member"(household_id, id);
ALTER TABLE "tickler" ADD CONSTRAINT tickler_account_same_hh FOREIGN KEY (household_id, account_id) REFERENCES "account"(household_id, id);
ALTER TABLE "tickler" ADD CONSTRAINT tickler_bill_same_hh FOREIGN KEY (household_id, bill_instance_id) REFERENCES "bill_instance"(household_id, id);
ALTER TABLE "notification" ADD CONSTRAINT notification_member_same_hh FOREIGN KEY (household_id, member_id) REFERENCES "member"(household_id, id);
ALTER TABLE "notification" ADD CONSTRAINT notification_bill_same_hh FOREIGN KEY (household_id, bill_instance_id) REFERENCES "bill_instance"(household_id, id);
ALTER TABLE "notification" ADD CONSTRAINT notification_tickler_same_hh FOREIGN KEY (household_id, tickler_id) REFERENCES "tickler"(household_id, id);
--> statement-breakpoint

-- ---------- row-level security ----------
ALTER TABLE "household" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "household" FORCE ROW LEVEL SECURITY;
CREATE POLICY household_isolation ON "household"
  USING (id = app_current_household())
  WITH CHECK (id = app_current_household());
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['member','payee','account','bill_instance','payment',
                           'balance_snapshot','rate_change','tickler','notification']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON %I USING (household_id = app_current_household()) '
                   'WITH CHECK (household_id = app_current_household())', t || '_isolation', t);
  END LOOP;
END $$;
--> statement-breakpoint
ALTER TABLE "audit_event" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_event" FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_event_read ON "audit_event" FOR SELECT
  USING (household_id = app_current_household());
--> statement-breakpoint

-- ---------- updated_at maintenance ----------
CREATE OR REPLACE FUNCTION app_touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['household','member','payee','account','bill_instance','tickler','notification']
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION app_touch_updated_at()',
                   t || '_touch_updated_at', t);
  END LOOP;
END $$;
--> statement-breakpoint

-- ---------- audit trail (FR-10) ----------
-- Runs as the function owner (SECURITY DEFINER) so the app role can read the
-- audit log but never write, edit or delete it directly.
CREATE OR REPLACE FUNCTION app_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  hh uuid;
  rid text;
BEGIN
  IF TG_TABLE_NAME = 'household' THEN
    hh := COALESCE(NEW.id, OLD.id);
  ELSE
    hh := COALESCE(NEW.household_id, OLD.household_id);
  END IF;
  rid := COALESCE(NEW.id, OLD.id)::text;
  INSERT INTO audit_event (household_id, actor_member_id, table_name, row_id, action, before, after)
  VALUES (hh, app_current_member(), TG_TABLE_NAME, rid, lower(TG_OP),
          CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN to_jsonb(OLD) END,
          CASE WHEN TG_OP IN ('INSERT','UPDATE') THEN to_jsonb(NEW) END);
  RETURN NULL;
END $$;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  -- notification is deliberately excluded: it is machine-written delivery
  -- tracking with its own timestamps, and auditing it would flood the log.
  FOREACH t IN ARRAY ARRAY['household','member','payee','account','bill_instance','payment',
                           'balance_snapshot','rate_change','tickler']
  LOOP
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON %I '
                   'FOR EACH ROW EXECUTE FUNCTION app_audit()', t || '_audit', t);
  END LOOP;
END $$;
--> statement-breakpoint

-- ---------- privileged entry points ----------
-- Sign-in lookup: before we know the household we must find the member by
-- their Clerk user id. This narrow function returns only that one mapping.
CREATE OR REPLACE FUNCTION app_resolve_member(p_clerk_user_id text)
RETURNS TABLE (member_id uuid, household_id uuid, role member_role)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.id, m.household_id, m.role FROM member m WHERE m.clerk_user_id = p_clerk_user_id
$$;
--> statement-breakpoint
-- Create a household with its first (owner) member. The app only calls this
-- for the configured owner email; the function refuses a Clerk user who
-- already belongs to a household.
CREATE OR REPLACE FUNCTION app_create_household(
  p_name text, p_time_zone text, p_clerk_user_id text, p_display_name text, p_email text)
RETURNS TABLE (member_id uuid, household_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE hh uuid; mid uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM member WHERE clerk_user_id = p_clerk_user_id) THEN
    RAISE EXCEPTION 'user already belongs to a household';
  END IF;
  INSERT INTO household (name, time_zone) VALUES (p_name, p_time_zone) RETURNING id INTO hh;
  INSERT INTO member (household_id, clerk_user_id, role, display_name, email)
    VALUES (hh, p_clerk_user_id, 'owner', p_display_name, p_email) RETURNING id INTO mid;
  RETURN QUERY SELECT mid, hh;
END $$;
--> statement-breakpoint
-- Join an existing household as a member. The app calls this only after
-- verifying a Clerk invitation that names the household.
CREATE OR REPLACE FUNCTION app_join_household(
  p_household_id uuid, p_clerk_user_id text, p_display_name text, p_email text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE mid uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM member WHERE clerk_user_id = p_clerk_user_id) THEN
    RAISE EXCEPTION 'user already belongs to a household';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM household WHERE id = p_household_id) THEN
    RAISE EXCEPTION 'household not found';
  END IF;
  INSERT INTO member (household_id, clerk_user_id, role, display_name, email)
    VALUES (p_household_id, p_clerk_user_id, 'member', p_display_name, p_email) RETURNING id INTO mid;
  RETURN mid;
END $$;
--> statement-breakpoint
-- Background jobs (reminder scans) iterate households, then work inside each
-- one with the normal RLS context.
CREATE OR REPLACE FUNCTION app_list_households()
RETURNS TABLE (household_id uuid, time_zone text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, time_zone FROM household
$$;
--> statement-breakpoint

-- ---------- grants ----------
GRANT USAGE ON SCHEMA public TO nuttkracker_app;
GRANT SELECT, UPDATE ON "household" TO nuttkracker_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "member", "payee", "account", "bill_instance", "payment",
  "balance_snapshot", "rate_change", "tickler", "notification" TO nuttkracker_app;
GRANT SELECT ON "audit_event" TO nuttkracker_app;
REVOKE ALL ON FUNCTION app_resolve_member(text), app_create_household(text, text, text, text, text),
  app_join_household(uuid, text, text, text), app_list_households(), app_audit() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_resolve_member(text), app_create_household(text, text, text, text, text),
  app_join_household(uuid, text, text, text), app_list_households() TO nuttkracker_app;
GRANT EXECUTE ON FUNCTION app_current_household(), app_current_member() TO nuttkracker_app;
