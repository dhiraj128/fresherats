import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { createSupabaseServerClient, isSupabaseServerConfigured } from '@/lib/supabase-server';
import { pingGeminiLive } from '@/lib/llm';

export const dynamic = 'force-dynamic';

interface HealthCheckResult {
  status: 'PASS' | 'FAIL' | 'WARN';
  detail: string;
  meta?: Record<string, unknown>;
}

export async function GET() {
  const checks: Record<string, HealthCheckResult> = {};

  // 1. Supabase DB connectivity + active verified jobs count
  if (!isSupabaseServerConfigured()) {
    checks.supabaseDb = {
      status: 'FAIL',
      detail: 'NEXT_PUBLIC_SUPABASE_URL or ANON_KEY missing/placeholder.',
    };
  } else {
    try {
      const supabase = await createSupabaseServerClient();
      if (!supabase) {
        checks.supabaseDb = { status: 'FAIL', detail: 'Could not initialize Supabase client.' };
      } else {
        const [activeRes, verifiedRes] = await Promise.all([
          supabase.from('jobs').select('id', { count: 'exact', head: true }).eq('is_active', true),
          supabase
            .from('jobs')
            .select('id', { count: 'exact', head: true })
            .eq('is_active', true)
            .eq('is_true_fresher', true),
        ]);
        if (activeRes.error || verifiedRes.error) {
          checks.supabaseDb = {
            status: 'FAIL',
            detail: activeRes.error?.message || verifiedRes.error?.message || 'Query error',
          };
        } else {
          checks.supabaseDb = {
            status: 'PASS',
            detail: `Connected (${verifiedRes.count ?? 0} verified fresher / ${activeRes.count ?? 0} total active jobs).`,
            meta: {
              activeJobs: activeRes.count ?? 0,
              verifiedFresherJobs: verifiedRes.count ?? 0,
            },
          };
        }
      }
    } catch (err) {
      checks.supabaseDb = {
        status: 'FAIL',
        detail: err instanceof Error ? err.message : 'Supabase connection error',
      };
    }
  }

  // 2. Supabase Google OAuth readiness (/auth/v1/settings)
  if (!isSupabaseServerConfigured()) {
    checks.googleOAuth = { status: 'FAIL', detail: 'Supabase env vars not configured.' };
  } else {
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
      const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
      const res = await fetch(`${url}/auth/v1/settings`, {
        headers: { apikey: anon },
        cache: 'no-store',
      });
      if (!res.ok) {
        checks.googleOAuth = { status: 'FAIL', detail: `/auth/v1/settings returned HTTP ${res.status}` };
      } else {
        const data = (await res.json()) as {
          external?: { google?: boolean };
          disable_signup?: boolean;
        };
        const enabled = data.external?.google === true;
        checks.googleOAuth = {
          status: enabled ? 'PASS' : 'FAIL',
          detail: enabled
            ? 'external.google === true (Google OAuth provider enabled).'
            : 'Google OAuth provider is disabled in Supabase Auth settings.',
          meta: {
            googleEnabled: enabled,
            disableSignup: Boolean(data.disable_signup),
          },
        };
      }
    } catch (err) {
      checks.googleOAuth = {
        status: 'FAIL',
        detail: err instanceof Error ? err.message : 'Auth settings probe failed.',
      };
    }
  }

  // 3. Gemini API live ping
  const gemini = await pingGeminiLive();
  checks.geminiApi = {
    status: gemini.ok ? 'PASS' : 'FAIL',
    detail: gemini.ok
      ? `Live ping succeeded via ${gemini.model}.`
      : `Gemini ping failed: ${gemini.error}`,
    meta: { model: gemini.model ?? null },
  };

  // 4. NEXT_PUBLIC_EXTENSION_ID format validation (32 lowercase letters a-p)
  const extId = (process.env.NEXT_PUBLIC_EXTENSION_ID ?? '').trim();
  const validExtId = /^[a-p]{32}$/.test(extId);
  checks.extensionId = {
    status: validExtId ? 'PASS' : 'FAIL',
    detail: validExtId
      ? 'Valid 32-char lowercase [a-p] Chrome Extension ID.'
      : 'Invalid or placeholder NEXT_PUBLIC_EXTENSION_ID (expected 32 lowercase letters a-p).',
    meta: { configured: Boolean(extId), length: extId.length },
  };

  // 5. Razorpay keys presence (live vs test vs setup-pending)
  const rzpKeyId = (process.env.RAZORPAY_KEY_ID ?? '').trim();
  const rzpSecret = (process.env.RAZORPAY_KEY_SECRET ?? '').trim();
  const hasRealRzp =
    Boolean(rzpKeyId) &&
    Boolean(rzpSecret) &&
    !rzpKeyId.includes('your-') &&
    !rzpSecret.includes('your-');
  const rzpMode = !hasRealRzp
    ? 'setup_pending'
    : rzpKeyId.startsWith('rzp_live_')
      ? 'live'
      : 'test';
  checks.razorpay = {
    status: hasRealRzp ? 'PASS' : 'WARN',
    detail:
      rzpMode === 'live'
        ? 'Live Razorpay keys configured.'
        : rzpMode === 'test'
          ? 'Test-mode Razorpay keys configured.'
          : 'Setup pending: add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET to enable live checkout.',
    meta: { mode: rzpMode },
  };

  // 6. Extension downloadable zip check
  const zipPath = path.join(process.cwd(), 'public', 'downloads', 'fresherats-extension.zip');
  const zipExists = fs.existsSync(zipPath);
  const zipBytes = zipExists ? fs.statSync(zipPath).size : 0;
  checks.extensionZip = {
    status: zipExists && zipBytes > 0 ? 'PASS' : 'FAIL',
    detail:
      zipExists && zipBytes > 0
        ? `Bundle ready (${Math.round(zipBytes / 1024)} KB).`
        : 'Missing public/downloads/fresherats-extension.zip.',
    meta: { bytes: zipBytes },
  };

  const hardFailed = Object.values(checks).some((c) => c.status === 'FAIL');
  return NextResponse.json(
    {
      overall: hardFailed ? 'FAIL' : 'PASS',
      checkedAt: new Date().toISOString(),
      checks,
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
