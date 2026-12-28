import type { MasterProfile } from '@fresher-ats/shared';
import { corsJson, corsPreflight } from '@/lib/cors';
import { createSupabaseAdminClient, resolveAuthContext } from '@/lib/supabase-server';
import { saveLocalProfile } from '@/lib/local-store';
import { loadUserEntitlements, makeReferralCode } from '@/lib/trial';

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  const ent = await loadUserEntitlements(auth);

  return corsJson(request, {
    profile: ent.profile,
    plan: ent.plan,
    planExpiresAt: ent.planExpiresAt,
    isPaid: ent.isPaid,
    freeCreditsRemaining: ent.freeCreditsRemaining,
    referralCode: ent.referralCode,
    totalReferrals: ent.totalReferrals,
    createdAt: ent.createdAt,
    trial: ent.trial,
    mode: auth.mode,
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
