-- FresherATS — Migration 002: Expand ATS sources to all 7 direct-company platforms
-- Adds smartrecruiters, workable, recruitee, workday + company_sources.ats_meta JSONB
-- Safe to run multiple times (idempotent).

-- 1. Add ats_meta JSONB column to company_sources (used by Workday wd_instance & site_id)
ALTER TABLE company_sources
  ADD COLUMN IF NOT EXISTS ats_meta JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 2. Replace CHECK constraints on company_sources.ats_type
DO $$
DECLARE
  cname text;
BEGIN
  FOR cname IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = 'company_sources'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%ats_type%'
  LOOP
    EXECUTE format('ALTER TABLE company_sources DROP CONSTRAINT %I', cname);
  END LOOP;
END $$;

ALTER TABLE company_sources
  ADD CONSTRAINT company_sources_ats_type_check
  CHECK (ats_type IN (
    'greenhouse',
    'lever',
    'ashby',
    'smartrecruiters',
    'workable',
    'recruitee',
    'workday'
  ));

-- 3. Replace CHECK constraints on jobs.ats_type
DO $$
DECLARE
  cname text;
BEGIN
  FOR cname IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = 'jobs'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%ats_type%'
  LOOP
    EXECUTE format('ALTER TABLE jobs DROP CONSTRAINT %I', cname);
  END LOOP;
END $$;

ALTER TABLE jobs
  ADD CONSTRAINT jobs_ats_type_check
  CHECK (ats_type IN (
    'greenhouse',
    'lever',
    'ashby',
    'smartrecruiters',
    'workable',
    'recruitee',
    'workday'
  ));

-- 4. Performance indexes for egress-safe paginated & freshness queries
CREATE INDEX IF NOT EXISTS idx_jobs_active_fresh
  ON jobs (is_active, is_true_fresher, posted_at DESC);

CREATE INDEX IF NOT EXISTS idx_jobs_active_ats
  ON jobs (is_active, ats_type, posted_at DESC);

-- 5. Explicit table & sequence grants for Supabase Data API roles (prevents 42501 permission denied)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON public.jobs TO anon, authenticated;
GRANT SELECT ON public.company_sources TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.applications TO authenticated;
GRANT SELECT, INSERT ON public.usage_logs TO authenticated;

GRANT ALL PRIVILEGES ON TABLE
  public.profiles,
  public.company_sources,
  public.jobs,
  public.applications,
  public.usage_logs
TO service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
