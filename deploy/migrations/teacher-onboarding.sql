BEGIN;
ALTER TABLE invitations ADD COLUMN IF NOT EXISTS school_year text;
CREATE TABLE IF NOT EXISTS onboarding_years (
  school_year text PRIMARY KEY,
  reference_date date
);
CREATE TABLE IF NOT EXISTS onboarding_contacts (
  id serial PRIMARY KEY, school_year text NOT NULL, center_id integer NOT NULL,
  user_id integer NOT NULL, capacity text NOT NULL, "authorization" text NOT NULL,
  authorized_by integer NOT NULL, authorized_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  CONSTRAINT onboarding_contact_year_user_center UNIQUE(school_year,user_id,center_id)
);
CREATE TABLE IF NOT EXISTS onboarding_operations (
  id text PRIMARY KEY, actor_id integer NOT NULL, school_year text NOT NULL,
  subject text NOT NULL, message text NOT NULL, status text NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(), confirmed_at timestamptz
);
CREATE TABLE IF NOT EXISTS onboarding_recipients (
  id serial PRIMARY KEY, operation_id text NOT NULL REFERENCES onboarding_operations(id),
  user_id integer NOT NULL, center_id integer NOT NULL, email text NOT NULL,
  name text NOT NULL, reason text NOT NULL, status text NOT NULL DEFAULT 'preview',
  CONSTRAINT onboarding_recipient_operation_email UNIQUE(operation_id,email)
);
-- An initial recommendation, never an account deadline. Preserve human edits.
INSERT INTO onboarding_years(school_year,reference_date)
VALUES ('2026/2027','2027-01-31') ON CONFLICT DO NOTHING;
COMMIT;
