-- ============================================================
-- Migration 009 — AI Agent Team backend moves to Supabase
-- ============================================================
-- WHY: the AI team (task board, SOPs, projects, automations) was stored
-- in local SQLite, which cannot survive on Vercel serverless. The
-- founder's architecture order: Firebase = auth, Supabase = application
-- backend. This creates the six AI-team tables in Supabase Postgres.
--
-- HOW TO RUN: Supabase Dashboard → SQL Editor → paste → Run.
-- Safe to re-run (IF NOT EXISTS everywhere).
--
-- SECURITY: RLS is ENABLED and NO public policies are created, so only
-- the server (service_role key, already used by the app) can read or
-- write these tables. Anonymous/anon-key access gets nothing.
-- ============================================================

-- 1) Standalone task board (Captain Aarya's shared board)
CREATE TABLE IF NOT EXISTS ai_team_tasks (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  details    TEXT NOT NULL DEFAULT '',
  assignee   TEXT NOT NULL DEFAULT 'captain',
  priority   TEXT NOT NULL DEFAULT 'MEDIUM',      -- LOW, MEDIUM, HIGH, URGENT
  status     TEXT NOT NULL DEFAULT 'TODO',        -- TODO, IN_PROGRESS, BLOCKED, DONE
  work_log   TEXT NOT NULL DEFAULT '',
  due_date   TEXT,
  created_by TEXT NOT NULL DEFAULT 'founder',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_team_tasks_status_idx   ON ai_team_tasks (status);
CREATE INDEX IF NOT EXISTS ai_team_tasks_assignee_idx ON ai_team_tasks (assignee);

-- 2) Founder's standing orders (SOP library)
CREATE TABLE IF NOT EXISTS agent_sops (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  content     TEXT NOT NULL,
  dept        TEXT NOT NULL DEFAULT 'ALL',
  agent_id    TEXT,
  priority    TEXT NOT NULL DEFAULT 'MEDIUM',     -- LOW, MEDIUM, HIGH, CRITICAL
  status      TEXT NOT NULL DEFAULT 'ACTIVE',     -- DRAFT, ACTIVE, ARCHIVED
  version     INTEGER NOT NULL DEFAULT 1,
  source_type TEXT NOT NULL DEFAULT 'TEXT',       -- TEXT, FILE
  file_name   TEXT,
  tags        TEXT NOT NULL DEFAULT '',
  created_by  TEXT NOT NULL DEFAULT 'founder',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_sops_status_idx ON agent_sops (status);
CREATE INDEX IF NOT EXISTS agent_sops_dept_idx   ON agent_sops (dept);
CREATE INDEX IF NOT EXISTS agent_sops_agent_idx  ON agent_sops (agent_id);

-- 3) Startup project tree (programs -> sub-projects)
CREATE TABLE IF NOT EXISTS ai_projects (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'PLANNING',   -- PLANNING, ACTIVE, ON_HOLD, COMPLETED, CANCELLED
  priority    TEXT NOT NULL DEFAULT 'MEDIUM',
  progress    INTEGER NOT NULL DEFAULT 0,         -- 0-100
  parent_id   TEXT REFERENCES ai_projects (id) ON DELETE CASCADE,
  lead_agent  TEXT,
  due_date    TEXT,
  created_by  TEXT NOT NULL DEFAULT 'founder',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_projects_status_idx   ON ai_projects (status);
CREATE INDEX IF NOT EXISTS ai_projects_parent_idx   ON ai_projects (parent_id);

-- 4) Tasks inside projects (assigned to AI agents)
CREATE TABLE IF NOT EXISTS ai_project_tasks (
  id         TEXT PRIMARY KEY,
  project_id TEXT REFERENCES ai_projects (id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  details    TEXT NOT NULL DEFAULT '',
  assignee   TEXT,
  status     TEXT NOT NULL DEFAULT 'TODO',        -- TODO, IN_PROGRESS, REVIEW, DONE, BLOCKED
  priority   TEXT NOT NULL DEFAULT 'MEDIUM',
  work_log   TEXT NOT NULL DEFAULT '',
  due_date   TEXT,
  created_by TEXT NOT NULL DEFAULT 'founder',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_project_tasks_project_idx  ON ai_project_tasks (project_id);
CREATE INDEX IF NOT EXISTS ai_project_tasks_assignee_idx ON ai_project_tasks (assignee);
CREATE INDEX IF NOT EXISTS ai_project_tasks_status_idx   ON ai_project_tasks (status);

-- 5) Founder's automation builder (n8n-style, in-app)
CREATE TABLE IF NOT EXISTS automations (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  prompt      TEXT NOT NULL DEFAULT '',
  steps       TEXT NOT NULL DEFAULT '[]',         -- JSON: [{ title, instruction }]
  schedule    TEXT NOT NULL DEFAULT '',           -- '' = manual | presets
  status      TEXT NOT NULL DEFAULT 'ACTIVE',     -- ACTIVE, PAUSED
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  last_result TEXT NOT NULL DEFAULT '',
  created_by  TEXT NOT NULL DEFAULT 'founder',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS automations_status_idx    ON automations (status);
CREATE INDEX IF NOT EXISTS automations_next_run_idx  ON automations (next_run_at);

-- 6) Automation run history (full output of every run)
CREATE TABLE IF NOT EXISTS automation_runs (
  id            TEXT PRIMARY KEY,
  automation_id TEXT NOT NULL REFERENCES automations (id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'RUNNING',    -- RUNNING, SUCCESS, FAILED
  output        TEXT NOT NULL DEFAULT '',
  error         TEXT,
  steps_done    INTEGER NOT NULL DEFAULT 0,
  steps_total   INTEGER NOT NULL DEFAULT 0,
  trigger_type  TEXT NOT NULL DEFAULT 'manual',     -- manual, schedule
  started_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS automation_runs_automation_idx ON automation_runs (automation_id);
CREATE INDEX IF NOT EXISTS automation_runs_status_idx     ON automation_runs (status);
CREATE INDEX IF NOT EXISTS automation_runs_started_idx    ON automation_runs (started_at);

-- 7) Lock down: service role only (the app's server uses the service key;
--    anon/authenticated keys get nothing — these are internal ops tables).
ALTER TABLE ai_team_tasks     ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_sops        ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_projects       ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_project_tasks  ENABLE ROW LEVEL SECURITY;
ALTER TABLE automations       ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_runs   ENABLE ROW LEVEL SECURITY;

-- Done. After running this, execute:  bun run ai-team:backfill
-- (copies any existing local demo data into Supabase — idempotent).
