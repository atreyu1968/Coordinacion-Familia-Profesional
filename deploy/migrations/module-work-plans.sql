-- Additive only. No users, sessions, memberships or legacy tasks are changed.
BEGIN;
CREATE TABLE IF NOT EXISTS module_work_plans (
 id serial PRIMARY KEY, module_id integer NOT NULL REFERENCES modules(id),
 school_year text NOT NULL, phase text NOT NULL DEFAULT 'proposal' CHECK (phase IN ('proposal','confirmed')),
 title text NOT NULL, objective text NOT NULL DEFAULT '', fingerprint text NOT NULL,
 revision integer NOT NULL DEFAULT 1, confirmed_by integer REFERENCES users(id), confirmed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS module_work_plan_identity_uq ON module_work_plans(module_id,school_year);
CREATE TABLE IF NOT EXISTS module_work_tasks (
 id serial PRIMARY KEY, plan_id integer NOT NULL REFERENCES module_work_plans(id), stable_key text,
 title text NOT NULL, description text NOT NULL DEFAULT '', objective text NOT NULL DEFAULT '',
 priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high')),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','preparation','development','review','consultation','finished','postponed','archived')),
 start_date date, due_date date, deliverable text NOT NULL DEFAULT '',
 section_keys jsonb NOT NULL DEFAULT '[]', links jsonb NOT NULL DEFAULT '[]',
 CHECK (start_date IS NULL OR due_date IS NULL OR start_date <= due_date)
);
CREATE UNIQUE INDEX IF NOT EXISTS module_work_task_stable_uq ON module_work_tasks(plan_id,stable_key);
CREATE TABLE IF NOT EXISTS module_work_participants (
 id serial PRIMARY KEY, task_id integer NOT NULL REFERENCES module_work_tasks(id), user_id integer NOT NULL REFERENCES users(id),
 role text NOT NULL CHECK (role IN ('volunteer','responsible')), accepted_at timestamptz NOT NULL DEFAULT now(), left_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS module_work_participant_uq ON module_work_participants(task_id,user_id);
CREATE UNIQUE INDEX IF NOT EXISTS module_work_responsible_uq ON module_work_participants(task_id) WHERE role='responsible' AND left_at IS NULL;
CREATE TABLE IF NOT EXISTS module_work_delegations (
 id serial PRIMARY KEY, plan_id integer NOT NULL REFERENCES module_work_plans(id), user_id integer NOT NULL REFERENCES users(id),
 grantor_id integer NOT NULL REFERENCES users(id), kind text NOT NULL CHECK (kind IN ('delegation','substitution')),
 reason text NOT NULL, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
 accepted_at timestamptz, revoked_at timestamptz, CHECK (starts_at < ends_at)
);
CREATE TABLE IF NOT EXISTS module_work_history (
 id serial PRIMARY KEY, plan_id integer NOT NULL REFERENCES module_work_plans(id), actor_id integer NOT NULL REFERENCES users(id),
 action text NOT NULL, detail jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
