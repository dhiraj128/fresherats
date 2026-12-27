-- FresherATS — Migration 003: Lifetime Credits, New Plan Tiers, Referrals, Payments & Interview Prep Kit
-- Safe & idempotent to run multiple times.

-- 1. Expand profiles table for lifetime free credits & "Give 3, Get 3" referrals
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS free_credits_remaining INT NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS referral_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS referred_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS referral_bonus_awarded BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS total_referrals INT NOT NULL DEFAULT 0;

-- Replace plan CHECK constraint to accept new monetized tiers
DO $$
DECLARE
  cname text;
BEGIN
  FOR cname IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = 'profiles'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%plan%'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', cname);
  END LOOP;
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_plan_check
  CHECK (plan IN ('free', 'pro', 'apply_pass', 'placement_season', 'placement_complete'));

-- Backfill referral_code for any existing rows
UPDATE public.profiles
SET referral_code = 'FA-' || upper(substr(md5(user_id::text), 1, 8))
WHERE referral_code IS NULL;

-- 2. Expand applications table with 'assessment' status + interview_prep JSONB
DO $$
DECLARE
  cname text;
BEGIN
  FOR cname IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = 'applications'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.applications DROP CONSTRAINT %I', cname);
  END LOOP;
END $$;

ALTER TABLE public.applications
  ADD CONSTRAINT applications_status_check
  CHECK (status IN ('saved', 'applied', 'assessment', 'interview', 'rejected', 'offer'));

ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS interview_prep JSONB;

-- 3. Create payments table for Razorpay order/signature verification
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL CHECK (plan IN ('apply_pass', 'placement_season', 'placement_complete')),
  amount_paise INT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  razorpay_order_id TEXT NOT NULL UNIQUE,
  razorpay_payment_id TEXT,
  razorpay_signature TEXT,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_user_created
  ON public.payments (user_id, created_at DESC);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payments_select_own" ON public.payments;
CREATE POLICY "payments_select_own"
  ON public.payments FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "payments_insert_own" ON public.payments;
CREATE POLICY "payments_insert_own"
  ON public.payments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT ON public.payments TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.payments TO service_role;

-- 4. Atomic lifetime credit decrement RPC (prevents race conditions)
CREATE OR REPLACE FUNCTION public.decrement_free_credit(p_user_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_remaining INT;
BEGIN
  UPDATE public.profiles
  SET free_credits_remaining = free_credits_remaining - 1,
      updated_at = NOW()
  WHERE user_id = p_user_id
    AND free_credits_remaining > 0
  RETURNING free_credits_remaining INTO v_remaining;

  RETURN v_remaining;
END;
$$;

GRANT EXECUTE ON FUNCTION public.decrement_free_credit(UUID) TO authenticated, service_role;

-- 5. Atomic "Give 3, Get 3" referral bonus RPC (triggered when referred user saves profile)
CREATE OR REPLACE FUNCTION public.award_referral_bonus(p_referred_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_referrer UUID;
  v_already_awarded BOOLEAN;
BEGIN
  SELECT referred_by, referral_bonus_awarded
    INTO v_referrer, v_already_awarded
  FROM public.profiles
  WHERE user_id = p_referred_user_id
  FOR UPDATE;

  IF v_referrer IS NULL OR v_already_awarded OR v_referrer = p_referred_user_id THEN
    RETURN FALSE;
  END IF;

  UPDATE public.profiles
  SET free_credits_remaining = free_credits_remaining + 3,
      referral_bonus_awarded = TRUE,
      updated_at = NOW()
  WHERE user_id = p_referred_user_id;

  UPDATE public.profiles
  SET free_credits_remaining = free_credits_remaining + 3,
      total_referrals = total_referrals + 1,
      updated_at = NOW()
  WHERE user_id = v_referrer;

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.award_referral_bonus(UUID) TO authenticated, service_role;
