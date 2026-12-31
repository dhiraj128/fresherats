import crypto from 'node:crypto';
import {
  EMPTY_MASTER_PROFILE,
  FREE_TRIAL_AUTO_APPLY_LIMIT,
  FREE_TRIAL_DAYS,
  FREE_TRIAL_QA_LIMIT,
  FREE_TRIAL_RESUME_LIMIT,
  computeTrialStatus,
  getPlanDefinition,
  isPaidPlan,
  type MasterProfile,
  type PlanDefinition,
  type PlanType,
  type TrialStatus,
} from '@fresher-ats/shared';
import { corsJson } from '@/lib/cors';
import {
  createSupabaseAdminClient,
  type AuthContext,
} from '@/lib/supabase-server';
import {
  countLocalUsage,
  getLocalProfile,
} from '@/lib/local-store';

export type TrialBlockReason =
  | 'trial_expired'
  | 'resume_limit'
  | 'auto_apply_limit'
  | 'qa_limit'
  | 'plan_limit';

export interface UserEntitlements {
  profile: MasterProfile;
  plan: PlanType;
  planExpiresAt: string | null;
  isPaid: boolean;
  planDef: PlanDefinition | null;
  planWindowStart: string | null;
  freeCreditsRemaining: number;
  referralCode: string;
  totalReferrals: number;
  referralBonusAwarded: boolean;
  qaUsed: number;
  createdAt: string;
  trial: TrialStatus;
}

export function makeReferralCode(userId: string): string {
  return `FA-${crypto
    .createHash('md5')
    .update(userId)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase()}`;
}

export async function loadUserEntitlements(
  auth: AuthContext
): Promise<UserEntitlements> {
  if (auth.mode === 'local' || !auth.supabase) {
    const local = getLocalProfile();
    const createdAt = local.created_at || local.updated_at || new Date().toISOString();
    const resumesUsed = countLocalUsage('tailor');
    const autoAppliesUsed = countLocalUsage('auto_apply');
    const qaUsed = countLocalUsage('answer_question');
    const bonusResumeCredits =
      (local.referral_bonus_awarded ? 3 : 0) +
      Math.max(0, local.total_referrals ?? 0) * 3;
    const paid = isPaidPlan(local.plan, local.plan_expires_at);
    const planDef = paid ? getPlanDefinition(local.plan) : null;
    const trial = computeTrialStatus({
      createdAt,
      plan: local.plan,
      planExpiresAt: local.plan_expires_at,
      resumesUsed,
      autoAppliesUsed,
      bonusResumeCredits,
    });
    return {
      profile: local.master_profile,
      plan: local.plan,
      planExpiresAt: local.plan_expires_at,
      isPaid: paid,
      planDef,
      planWindowStart: null,
      freeCreditsRemaining: Math.max(
        0,
        (trial.resumeLimit ?? FREE_TRIAL_RESUME_LIMIT) - trial.resumesUsed
      ),
      referralCode: local.referral_code ?? 'FA-DEMO2026',
      totalReferrals: local.total_referrals ?? 0,
      referralBonusAwarded: Boolean(local.referral_bonus_awarded),
      qaUsed,
      createdAt,
      trial,
    };
  }

  const client = createSupabaseAdminClient() ?? auth.supabase;

  const { data: row } = await client
    .from('profiles')
    .select(
      'master_profile, plan, plan_expires_at, free_credits_remaining, referral_code, referral_bonus_awarded, total_referrals, created_at, updated_at'
    )
    .eq('user_id', auth.userId)
    .maybeSingle();

  const plan = ((row?.plan as PlanType | undefined) ?? 'free') as PlanType;
  const planExpiresAt = (row?.plan_expires_at as string | null | undefined) ?? null;
  const paid = isPaidPlan(plan, planExpiresAt);
  const planDef = paid ? getPlanDefinition(plan) : null;
  const createdAt =
    (row?.created_at as string | undefined) ||
    (row?.updated_at as string | undefined) ||
    new Date().toISOString();
  const referralBonusAwarded = Boolean(row?.referral_bonus_awarded);
  const totalReferrals =
    typeof row?.total_referrals === 'number' ? row.total_referrals : 0;
  const referralCode =
    (row?.referral_code as string | undefined) || makeReferralCode(auth.userId);

  const profile = (
    row?.master_profile && Object.keys(row.master_profile).length > 0
      ? row.master_profile
      : EMPTY_MASTER_PROFILE
  ) as MasterProfile;

  // For capped paid plans (starter: 10 resumes / 25 auto-applies), scope counts to current paid window
  let planWindowStart: string | null = null;
  if (paid && planDef && (planDef.resumeLimit !== null || planDef.autoApplyLimit !== null)) {
    const { data: latestPay } = await client
      .from('payments')
      .select('updated_at, created_at')
      .eq('user_id', auth.userId)
      .eq('plan', planDef.id)
      .eq('status', 'paid')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latestPay?.updated_at || latestPay?.created_at) {
      planWindowStart = String(latestPay.updated_at || latestPay.created_at);
    }
  }

  let tailorQuery = client
    .from('usage_logs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', auth.userId)
    .eq('action', 'tailor');
  let autoApplyQuery = client
    .from('usage_logs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', auth.userId)
    .eq('action', 'auto_apply');
  const qaQuery = client
    .from('usage_logs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', auth.userId)
    .eq('action', 'answer_question');

  if (planWindowStart) {
    tailorQuery = tailorQuery.gte('created_at', planWindowStart);
    autoApplyQuery = autoApplyQuery.gte('created_at', planWindowStart);
  }

  const [tailorRes, applyRes, qaRes] = await Promise.all([
    tailorQuery,
    autoApplyQuery,
    qaQuery,
  ]);

  const resumesUsed = tailorRes.count ?? 0;
  const autoAppliesUsed = applyRes.count ?? 0;
  const qaUsed = qaRes.count ?? 0;
  const bonusResumeCredits =
    (referralBonusAwarded ? 3 : 0) + Math.max(0, totalReferrals) * 3;

  const trial = computeTrialStatus({
    createdAt,
    plan,
    planExpiresAt,
    resumesUsed,
    autoAppliesUsed,
    bonusResumeCredits,
  });

  const freeCreditsRemaining = paid
    ? trial.resumeLimit !== null
      ? Math.max(0, trial.resumeLimit - resumesUsed)
      : 999
    : Math.max(0, (trial.resumeLimit ?? FREE_TRIAL_RESUME_LIMIT) - resumesUsed);

  return {
    profile,
    plan,
    planExpiresAt,
    isPaid: paid,
    planDef,
    planWindowStart,
    freeCreditsRemaining,
    referralCode,
    totalReferrals,
    referralBonusAwarded,
    qaUsed,
    createdAt,
    trial,
  };
}

export async function consumeUsageAtomically(params: {
  auth: AuthContext;
  action:
    | 'tailor'
    | 'auto_apply'
    | 'answer_question'
    | 'outreach'
    | 'linkedin_optimize'
    | 'project_upgrade';
  limit: number | null;
  since: string | null;
  jobId?: string | null;
}): Promise<{ allowed: boolean; usedCount: number; logId: string | null }> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error('Server database credentials unavailable for quota enforcement.');
  }

  const { data, error } = await admin.rpc('consume_usage_with_limit', {
    p_user_id: params.auth.userId,
    p_action: params.action,
    p_limit: params.limit,
    p_since: params.since,
    p_job_id: params.jobId ?? null,
  });

  if (error) {
    throw new Error(error.message);
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    allowed: Boolean(row?.allowed),
    usedCount: typeof row?.used_count === 'number' ? row.used_count : 0,
    logId: (row?.log_id as string | null | undefined) ?? null,
  };
}

export async function refundUsageLog(logId: string | null): Promise<void> {
  if (!logId) return;
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  await admin.from('usage_logs').delete().eq('id', logId);
}

export function buildTrialLimitMessage(
  reason: TrialBlockReason,
  trial: TrialStatus
): string {
  if (reason === 'trial_expired') {
    return `Your ${FREE_TRIAL_DAYS}-Day Free Trial has ended. Unlock 50% OFF — Starter Pack (₹99), Pro Apply (₹299), or Placement Complete (₹599) — to continue applying.`;
  }
  if (reason === 'resume_limit') {
    const limit = trial.resumeLimit ?? FREE_TRIAL_RESUME_LIMIT;
    return `You have used all ${limit} free AI tailored resumes in your ${FREE_TRIAL_DAYS}-day trial. Lock in 50% OFF (₹99 / ₹299 / ₹599) to keep tailoring.`;
  }
  if (reason === 'auto_apply_limit') {
    const limit = trial.autoApplyLimit ?? FREE_TRIAL_AUTO_APPLY_LIMIT;
    return `You have used all ${limit} free 1-Click Auto-Applies in your ${FREE_TRIAL_DAYS}-day trial. Unlock 50% OFF (₹99 / ₹299 / ₹599) to continue applying.`;
  }
  if (reason === 'qa_limit') {
    return `You have used all ${FREE_TRIAL_QA_LIMIT} free trial Q&A drafts. Unlock 50% OFF (₹99 / ₹299 / ₹599) for unlimited grounded answers.`;
  }
  return 'You have reached your Starter Pack limit. Upgrade to Pro Apply (₹299) or Placement Complete (₹599) for unlimited resumes and auto-applies.';
}

export function buildTrialLimitResponse(
  request: Request,
  reason: TrialBlockReason,
  trial: TrialStatus
) {
  return corsJson(
    request,
    {
      error: buildTrialLimitMessage(reason, trial),
      code: 'TRIAL_LIMIT_REACHED',
      upgradeUrl: '/pricing',
      reason,
      quotaExceeded: true,
      upgradeRequired: true,
      trial,
    },
    { status: 403 }
  );
}
