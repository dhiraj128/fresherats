-- FresherATS — Supabase PostgreSQL Schema & Strict RLS Policies
-- Matches Section 04 of fresherats_antigravity_blueprint.pdf
-- Run this SQL in the Supabase SQL Editor.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Student Master Profiles
CREATE TABLE IF NOT EXISTS profiles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    email TEXT,
    master_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
    plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
    plan_expires_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Curated Company Sources for Python Cron Scraper
CREATE TABLE IF NOT EXISTS company_sources (
    id SERIAL PRIMARY KEY,
    company_name TEXT NOT NULL,
    ats_type TEXT NOT NULL CHECK (ats_type IN ('greenhouse', 'lever', 'ashby')),
    board_slug TEXT NOT NULL,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE(ats_type, board_slug)
);

-- 3. Direct-ATS Verified Fresher Jobs
CREATE TABLE IF NOT EXISTS jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    external_id TEXT NOT NULL,
    ats_type TEXT NOT NULL CHECK (ats_type IN ('greenhouse', 'lever', 'ashby')),
    company_name TEXT NOT NULL,
    title TEXT NOT NULL,
    role_category TEXT NOT NULL,
    location TEXT NOT NULL,
    is_remote BOOLEAN NOT NULL DEFAULT FALSE,
    apply_url TEXT NOT NULL UNIQUE,
    jd_text TEXT NOT NULL,
    extracted_skills TEXT[] DEFAULT '{}',
    is_true_fresher BOOLEAN NOT NULL DEFAULT TRUE,
    trap_reason TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    posted_at TIMESTAMPTZ,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_jobs_active_cat ON jobs (is_active, role_category, posted_at DESC);

-- 4. Application Tracker & Resume Vault
-- Note: status/cold_email_draft/created_at/updated_at continue after the blueprint page 6 line break.
CREATE TABLE IF NOT EXISTS applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    job_id UUID REFERENCES jobs(id) ON DELETE SET NULL,
    company_name TEXT NOT NULL,
    job_title TEXT NOT NULL,
    apply_url TEXT NOT NULL,
    tailored_resume JSONB NOT NULL,
    ats_score_before INT,
    ats_score_after INT,
    status TEXT NOT NULL DEFAULT 'saved' CHECK (status IN ('saved', 'applied', 'interview', 'rejected', 'offer')),
    cold_email_draft TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_applications_user_created ON applications (user_id, created_at DESC);

-- 5. Daily AI Quota Usage Logs (referenced in Phase 4: 3/day free quota)
CREATE TABLE IF NOT EXISTS usage_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    action TEXT NOT NULL DEFAULT 'tailor' CHECK (action IN ('tailor', 'parse', 'answer_question')),
    job_id UUID REFERENCES jobs(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_usage_logs_user_action_date ON usage_logs (user_id, action, created_at DESC);

-- Enable Row-Level Security on all 5 tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_logs ENABLE ROW LEVEL SECURITY;

-- Profiles RLS: users can only read/write their own profile
CREATE POLICY "profiles_select_own"
    ON profiles FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "profiles_insert_own"
    ON profiles FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "profiles_update_own"
    ON profiles FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Company Sources RLS: public read enabled sources; writes restricted to service_role
CREATE POLICY "company_sources_select_enabled"
    ON company_sources FOR SELECT
    USING (is_enabled = TRUE);

-- Jobs RLS: public read active direct-ATS jobs (no login wall); writes restricted to service_role
CREATE POLICY "jobs_public_select_active"
    ON jobs FOR SELECT
    USING (is_active = TRUE);

-- Applications RLS: strict per-user isolation
CREATE POLICY "applications_select_own"
    ON applications FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "applications_insert_own"
    ON applications FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "applications_update_own"
    ON applications FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "applications_delete_own"
    ON applications FOR DELETE
    USING (auth.uid() = user_id);

-- Usage Logs RLS: users can read and insert their own quota records
CREATE POLICY "usage_logs_select_own"
    ON usage_logs FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "usage_logs_insert_own"
    ON usage_logs FOR INSERT
    WITH CHECK (auth.uid() = user_id);
