import crypto from 'node:crypto';
import {
  EMPTY_MASTER_PROFILE,
  isPaidPlan,
  type MasterProfile,
  type PlanType,
} from '@fresher-ats/shared';
import { corsJson, corsPreflight } from '@/lib/cors';
import { createSupabaseAdminClient, resolveAuthContext } from '@/lib/supabase-server';
import { getLocalProfile, saveLocalProfile } from '@/lib/local-store';

function makeReferralCode(userId: string): string {
  return `FA-${crypto.createHash('md5').update(userId).digest('hex').slice(0, 8).toUpperCase()}`;
}

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  if (auth.mode === 'local' || !auth.supabase) {
    const profile = getLocalProfile();
    const paid = isPaidPlan(profile.plan, profile.plan_expires_at);
    return corsJson(request, {
      profile: profile.master_profile,
      plan: profile.plan,
      planExpiresAt: profile.plan_expires_at,
      isPaid: paid,
      freeCreditsRemaining: profile.free_credits_remaining ?? 3,
      referralCode: profile.referral_code ?? 'FA-DEMO2026',
      totalReferrals: profile.total_referrals ?? 0,
      mode: 'local',
    });
  }

  const { data: row } = await auth.supabase
    .from('profiles')
    .select('*')
    .eq('user_id', auth.userId)
    .maybeSingle();

  const plan = (row?.plan as PlanType | undefined) ?? 'free';
  const planExpiresAt = (row?.plan_expires_at as string | null | undefined) ?? null;
  const freeCreditsRemaining =
    typeof row?.free_credits_remaining === 'number'
      ? row.free_credits_remaining
      : 3;
  const referralCode =
    (row?.referral_code as string | undefined) || makeReferralCode(auth.userId);
  const totalReferrals =
    typeof row?.total_referrals === 'number' ? row.total_referrals : 0;

  const masterProfile = (row?.master_profile &&
  Object.keys(row.master_profile).length > 0
    ? row.master_profile
    : EMPTY_MASTER_PROFILE) as MasterProfile;

  return corsJson(request, {
    profile: masterProfile,
    plan,
    planExpiresAt,
    isPaid: isPaidPlan(plan, planExpiresAt),
    freeCreditsRemaining,
    referralCode,
    totalReferrals,
    mode: 'supabase',
  });
}

export async function PUT(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  let body: { profile?: MasterProfile };
  try {
    body = (await request.json()) as { profile?: MasterProfile };
  } catch {
    return corsJson(request, { error: 'Invalid JSON payload' }, { status: 400 });
  }

  if (!body.profile || !body.profile.basics || !body.profile.skills) {
    return corsJson(
      request,
      { error: 'Invalid MasterProfile payload' },
      { status: 400 }
    );
  }

  const sanitized: MasterProfile = {
    ...body.profile,
    projects: (body.profile.projects || []).slice(0, 6),
  };

  if (auth.mode === 'local' || !auth.supabase) {
    const saved = saveLocalProfile(sanitized);
    return corsJson(request, {
      profile: saved.master_profile,
      updatedAt: saved.updated_at,
      referralBonusAwarded: false,
      mode: 'local',
    });
  }

  const now = new Date().toISOString();
  const { error } = await auth.supabase.from('profiles').upsert({
    user_id: auth.userId,
    full_name: sanitized.basics.fullName || auth.fullName,
    email: sanitized.basics.email || auth.email,
    master_profile: sanitized,
    referral_code: makeReferralCode(auth.userId),
    updated_at: now,
  });

  if (error) {
    return corsJson(request, { error: error.message }, { status: 500 });
  }

  let referralBonusAwarded = false;
  const admin = createSupabaseAdminClient();
  if (admin && sanitized.basics.fullName?.trim()) {
    const { data: bonus } = await admin.rpc('award_referral_bonus', {
      p_referred_user_id: auth.userId,
    });
    referralBonusAwarded = Boolean(bonus);
  }

  return corsJson(request, {
    profile: sanitized,
    updatedAt: now,
    referralBonusAwarded,
    mode: 'supabase',
  });
}
