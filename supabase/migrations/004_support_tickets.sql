-- FresherATS — Migration 004: Zero-Cost Help & Support Tickets System
-- Safe & idempotent to run multiple times.

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  user_plan TEXT NOT NULL DEFAULT 'free',
  category TEXT NOT NULL CHECK (category IN ('bug', 'payment', 'feedback', 'broken_job')),
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  payment_id TEXT,
  page_url TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_status_created
  ON public.support_tickets (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_user_created
  ON public.support_tickets (user_id, created_at DESC);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "support_tickets_select_own" ON public.support_tickets;
CREATE POLICY "support_tickets_select_own"
  ON public.support_tickets FOR SELECT
  USING (auth.uid() = user_id);

GRANT SELECT ON public.support_tickets TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.support_tickets TO service_role;
