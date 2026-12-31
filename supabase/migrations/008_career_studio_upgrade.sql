-- 008_career_studio_upgrade.sql
-- Non-destructive migration for:
--   1. Job Tracker columns on public.applications (applied_date, follow_up_date, notes, company_domain)
--   2. Stateful multi-turn AI Mock Interview table (public.interview_sessions) with strict RLS

ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS applied_date date,
  ADD COLUMN IF NOT EXISTS follow_up_date date,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS company_domain text;

CREATE TABLE IF NOT EXISTS public.interview_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL,
  company_name text NOT NULL DEFAULT '',
  target_role text NOT NULL,
  jd_text text NOT NULL DEFAULT '',
  round_mode text NOT NULL DEFAULT 'full_mix'
    CHECK (round_mode IN ('full_mix', 'project_deep_dive', 'technical', 'hr_behavioral')),
  total_questions integer NOT NULL DEFAULT 6,
  questions_asked integer NOT NULL DEFAULT 0,
  is_sample boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'completed')),
  messages jsonb NOT NULL DEFAULT '[]'::jsonb,
  scorecard jsonb,
  overall_score integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_interview_sessions_user_created
  ON public.interview_sessions (user_id, created_at DESC);

ALTER TABLE public.interview_sessions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'interview_sessions' AND policyname = 'interview_sessions_select_own'
  ) THEN
    CREATE POLICY interview_sessions_select_own ON public.interview_sessions
      FOR SELECT USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'interview_sessions' AND policyname = 'interview_sessions_insert_own'
  ) THEN
    CREATE POLICY interview_sessions_insert_own ON public.interview_sessions
      FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'interview_sessions' AND policyname = 'interview_sessions_update_own'
  ) THEN
    CREATE POLICY interview_sessions_update_own ON public.interview_sessions
      FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'interview_sessions' AND policyname = 'interview_sessions_delete_own'
  ) THEN
    CREATE POLICY interview_sessions_delete_own ON public.interview_sessions
      FOR DELETE USING (auth.uid() = user_id);
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_sessions TO service_role;
