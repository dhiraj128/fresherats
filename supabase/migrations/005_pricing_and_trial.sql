-- FresherATS — Migration 005: 50% OFF 3-Tier Pricing, 14-Day Trial & 3-Apply Cap
-- Safe & idempotent to run multiple times.

-- 1. Add profiles.created_at for authoritative 14-day free trial calculation
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Backfill existing profiles.created_at from auth.users.created_at
UPDATE public.profiles p
SET created_at = u.created_at
FROM auth.users u
WHERE p.user_id = u.id
  AND p.created_at IS DISTINCT FROM u.created_at
  AND u.created_at IS NOT NULL;

-- 2. Expand profiles_plan_check to support new 3 paid plans + legacy paid slugs
DO $$
DECLARE
  cname text;
BEGIN
  FOR cname IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'profiles'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%plan%'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', cname);
  END LOOP;
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_plan_check
  CHECK (plan IN ('free', 'pro', 'apply_pass', 'placement_season', 'starter', 'pro_apply', 'placement_complete'));

-- 3. Expand payments_plan_check for new active plans + legacy paid plans
DO $$
DECLARE
  cname text;
BEGIN
  FOR cname IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'payments'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%plan%'
  LOOP
    EXECUTE format('ALTER TABLE public.payments DROP CONSTRAINT %I', cname);
  END LOOP;
END $$;

ALTER TABLE public.payments
  ADD CONSTRAINT payments_plan_check
  CHECK (plan IN ('apply_pass', 'placement_season', 'starter', 'pro_apply', 'placement_complete'));

-- 4. Expand usage_logs_action_check to include 'auto_apply'
DO $$
DECLARE
  cname text;
BEGIN
  FOR cname IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'usage_logs'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%action%'
  LOOP
    EXECUTE format('ALTER TABLE public.usage_logs DROP CONSTRAINT %I', cname);
  END LOOP;
END $$;

ALTER TABLE public.usage_logs
  ADD CONSTRAINT usage_logs_action_check
  CHECK (action IN ('tailor', 'parse', 'answer_question', 'auto_apply'));

-- Ensure fast indexed quota lookups on (user_id, action, created_at DESC)
CREATE INDEX IF NOT EXISTS idx_usage_logs_user_action_date
  ON public.usage_logs (user_id, action, created_at DESC);

-- 5. Atomic server-only usage quota consumer (prevents race conditions on 3-cap)
CREATE OR REPLACE FUNCTION public.consume_usage_with_limit(
  p_user_id UUID,
  p_action TEXT,
  p_limit INT DEFAULT NULL,
  p_since TIMESTAMPTZ DEFAULT NULL,
  p_job_id UUID DEFAULT NULL
)
RETURNS TABLE(allowed BOOLEAN, used_count INT, log_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT;
  v_log_id UUID;
BEGIN
  IF p_action NOT IN ('tailor', 'parse', 'answer_question', 'auto_apply') THEN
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
$$;

REVOKE ALL ON FUNCTION public.consume_usage_with_limit(UUID, TEXT, INT, TIMESTAMPTZ, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_usage_with_limit(UUID, TEXT, INT, TIMESTAMPTZ, UUID)
  TO service_role;
