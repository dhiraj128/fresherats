-- 009_interview_proctoring.sql
-- Non-destructive migration adding client-side proctoring & camera presence telemetry
-- to public.interview_sessions (zero video frames uploaded; JSON summary only).

ALTER TABLE public.interview_sessions
  ADD COLUMN IF NOT EXISTS proctoring_report jsonb;

-- Ensure existing role grants remain intact for authenticated & service_role only.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_sessions TO service_role;
