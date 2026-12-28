import {
  computeTrialStatus,
  type Job,
} from '@fresher-ats/shared';
import { corsJson, corsPreflight } from '@/lib/cors';
import { createSupabaseAdminClient, resolveAuthContext } from '@/lib/supabase-server';
import {
  addLocalApplication,
  recordLocalUsage,
} from '@/lib/local-store';
import { SAMPLE_JOBS } from '@/lib/sample-data';
import { tailorResumeWithZeroHallucination } from '@/lib/llm';
import {
  buildTrialLimitResponse,
  consumeUsageAtomically,
  loadUserEntitlements,
  refundUsageLog,
} from '@/lib/trial';

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  let body: {
    jobId?: string;
    companyName?: string;
    jobTitle?: string;
    applyUrl?: string;
    jdText?: string;
    extractedSkills?: string[];
  };

  try {
    body = await request.json();
  } catch {
    return corsJson(request, { error: 'Invalid JSON body' }, { status: 400 });
  }

  let companyName = body.companyName?.trim() || 'Target Company';
  let jobTitle = body.jobTitle?.trim() || 'Software Engineer';
  let applyUrl = body.applyUrl?.trim() || 'https://fresherats.app/custom';
  let jdText = body.jdText?.trim() || '';
  let extraSkills = body.extractedSkills || [];
  const jobId: string | null = body.jobId ?? null;

  if (jobId) {
    if (auth.mode === 'supabase' && auth.supabase) {
      const { data: jobRow } = await auth.supabase
        .from('jobs')
        .select('*')
        .eq('id', jobId)
        .maybeSingle();
      if (jobRow) {
        const job = jobRow as Job;
        companyName = job.company_name;
        jobTitle = job.title;
        applyUrl = job.apply_url;
        jdText = jdText || job.jd_text;
        extraSkills = extraSkills.length ? extraSkills : job.extracted_skills;
      }
    } else {
      const sampleJob = SAMPLE_JOBS.find((j) => j.id === jobId);
      if (sampleJob) {
        companyName = sampleJob.company_name;
        jobTitle = sampleJob.title;
        applyUrl = sampleJob.apply_url;
        jdText = jdText || sampleJob.jd_text;
        extraSkills = extraSkills.length ? extraSkills : sampleJob.extracted_skills;
      }
    }
  }

  if (!jdText || jdText.length < 20) {
    return corsJson(
      request,
      { error: 'Job description text (minimum 20 characters) is required.' },
      { status: 400 }
    );
  }

  const ent = await loadUserEntitlements(auth);
  const { profile, isPaid, planWindowStart, referralBonusAwarded, totalReferrals } = ent;
  let currentTrial = ent.trial;
  let freeCreditsRemaining = ent.freeCreditsRemaining;
  let reservedLogId: string | null = null;
  let usedCountAfter = currentTrial.resumesUsed;

  // 1. Block immediately if non-paid 14-day trial expired
  if (!isPaid && currentTrial.isExpired) {
    return buildTrialLimitResponse(request, 'trial_expired', currentTrial);
  }

  // 2. Enforce resume limit atomically BEFORE calling Gemini to prevent concurrent bypass
  if (auth.mode === 'local' || !auth.supabase) {
    if (!isPaid || currentTrial.resumeLimit !== null) {
      if (currentTrial.resumeLimit !== null && currentTrial.resumesUsed >= currentTrial.resumeLimit) {
        return buildTrialLimitResponse(
          request,
          isPaid ? 'plan_limit' : 'resume_limit',
          currentTrial
        );
      }
    }
  } else {
    try {
      const consumed = await consumeUsageAtomically({
        auth,
        action: 'tailor',
        limit: currentTrial.resumeLimit,
        since: planWindowStart,
        jobId,
      });
      if (!consumed.allowed) {
        const reason = isPaid ? 'plan_limit' : 'resume_limit';
        return buildTrialLimitResponse(request, reason, currentTrial);
      }
      reservedLogId = consumed.logId;
      usedCountAfter = consumed.usedCount;
      const bonusCredits = (referralBonusAwarded ? 3 : 0) + Math.max(0, totalReferrals) * 3;
      currentTrial = computeTrialStatus({
        createdAt: ent.createdAt,
        plan: ent.plan,
        planExpiresAt: ent.planExpiresAt,
        resumesUsed: usedCountAfter,
        autoAppliesUsed: currentTrial.autoAppliesUsed,
        bonusResumeCredits: bonusCredits,
      });
      freeCreditsRemaining =
        currentTrial.resumeLimit !== null
          ? Math.max(0, currentTrial.resumeLimit - usedCountAfter)
          : 999;
    } catch (err) {
      return corsJson(
        request,
        { error: err instanceof Error ? err.message : 'Quota check failed.' },
        { status: 500 }
      );
    }
  }

  let tailoredResult: Awaited<ReturnType<typeof tailorResumeWithZeroHallucination>>;
  try {
    tailoredResult = await tailorResumeWithZeroHallucination({
      profile,
      jdText,
      companyName,
      jobTitle,
      extraSkills,
    });
  } catch (err) {
    // Refund reserved usage_logs row on LLM failure so no trial credit is leaked
    await refundUsageLog(reservedLogId);
    return corsJson(
      request,
      { error: err instanceof Error ? err.message : 'Resume tailoring failed.' },
      { status: 500 }
    );
  }

  const { tailored, usedFallback } = tailoredResult;
  let applicationId: string | null = null;

  if (auth.mode === 'local' || !auth.supabase) {
    const saved = addLocalApplication({
      jobId,
      companyName,
      jobTitle,
      applyUrl,
      tailored,
    });
    recordLocalUsage('tailor', jobId);
    usedCountAfter = currentTrial.resumesUsed + 1;
    const bonusCredits = (referralBonusAwarded ? 3 : 0) + Math.max(0, totalReferrals) * 3;
    currentTrial = computeTrialStatus({
      createdAt: ent.createdAt,
      plan: ent.plan,
      planExpiresAt: ent.planExpiresAt,
      resumesUsed: usedCountAfter,
      autoAppliesUsed: currentTrial.autoAppliesUsed,
      bonusResumeCredits: bonusCredits,
    });
    freeCreditsRemaining =
      currentTrial.resumeLimit !== null
        ? Math.max(0, currentTrial.resumeLimit - usedCountAfter)
        : 999;
    applicationId = saved.id;
  } else {
    const { data: inserted } = await auth.supabase
      .from('applications')
      .insert({
        user_id: auth.userId,
        job_id: jobId,
        company_name: companyName,
        job_title: jobTitle,
        apply_url: applyUrl,
        tailored_resume: tailored,
        ats_score_before: tailored.atsScoreBefore,
        ats_score_after: tailored.atsScoreAfter,
        status: 'saved',
        cold_email_draft: tailored.coldEmailDraft,
      })
      .select('id')
      .single();

    if (!isPaid) {
      const admin = createSupabaseAdminClient() ?? auth.supabase;
      await admin
        .from('profiles')
        .update({
          free_credits_remaining: freeCreditsRemaining,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', auth.userId);
    }

    applicationId = inserted?.id ?? null;
  }

  return corsJson(request, {
    tailored,
    applicationId,
    freeCreditsRemaining,
    isPaid,
    usedFallback,
    trial: currentTrial,
  });
}
