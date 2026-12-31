-- 010_plan_usage_and_difficulty.sql
-- Non-destructive migration for:
--   1. Dynamic mock interview difficulty ('basic' | 'medium' | 'hard') on public.interview_sessions
--   2. Server-side atomic usage tracking for outreach, linkedin_optimize, and project_upgrade

ALTER TABLE public.interview_sessions
  ADD COLUMN IF NOT EXISTS difficulty text NOT NULL DEFAULT 'medium';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.interview_sessions'::regclass
      AND conname = 'interview_sessions_difficulty_check'
  ) THEN
    ALTER TABLE public.interview_sessions
      ADD CONSTRAINT interview_sessions_difficulty_check
      CHECK (difficulty IN ('basic', 'medium', 'hard'));
  END IF;
END $$;

ALTER TABLE public.usage_logs
  DROP CONSTRAINT IF EXISTS usage_logs_action_check;

ALTER TABLE public.usage_logs
  ADD CONSTRAINT usage_logs_action_check
  CHECK (
    action = ANY (
      ARRAY[
        'tailor'::text,
        'parse'::text,
        'answer_question'::text,
        'auto_apply'::text,
        'outreach'::text,
        'linkedin_optimize'::text,
        'project_upgrade'::text
      ]
    )
  );

CREATE OR REPLACE FUNCTION public.consume_usage_with_limit(
  p_user_id uuid,
  p_action text,
  p_limit integer DEFAULT NULL::integer,
  p_since timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_job_id uuid DEFAULT NULL::uuid
)
RETURNS TABLE(allowed boolean, used_count integer, log_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_count INT;
  v_log_id UUID;
BEGIN
  IF p_action NOT IN (
    'tailor', 'parse', 'answer_question', 'auto_apply',
    'outreach', 'linkedin_optimize', 'project_upgrade'
  ) THEN
    RAISE EXCEPTION 'Invalid usage action: %', p_action;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(p_user_id::text || ':' || p_action, 0)
  );

  SELECT COUNT(*)::INT
    INTO v_count
  FROM public.usage_logs ul
  WHERE ul.user_id = p_user_id
    AND ul.action = p_action
    AND (p_since IS NULL OR ul.created_at >= p_since);

  IF p_limit IS NOT NULL AND v_count >= p_limit THEN
    RETURN QUERY SELECT FALSE, v_count, NULL::UUID;
    RETURN;
  END IF;

  INSERT INTO public.usage_logs (user_id, action, job_id)
  VALUES (p_user_id, p_action, p_job_id)
  RETURNING id INTO v_log_id;

  RETURN QUERY SELECT TRUE, v_count + 1, v_log_id;
END;
$function$;

-- Ensure grants stay intact
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_sessions TO service_role;
