import {
  EMPTY_MASTER_PROFILE,
  isPaidPlan,
  type Job,
  type MasterProfile,
  type PlanType,
} from '@fresher-ats/shared';
import { corsJson, corsPreflight } from '@/lib/cors';
import { createSupabaseAdminClient, resolveAuthContext } from '@/lib/supabase-server';
import {
  addLocalApplication,
  decrementLocalFreeCredit,
  getLocalProfile,
  incrementLocalFreeCredit,
  recordLocalUsage,
} from '@/lib/local-store';
import { SAMPLE_JOBS } from '@/lib/sample-data';
import { tailorResumeWithZeroHallucination } from '@/lib/llm';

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
  let jobId: string | null = body.jobId ?? null;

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

  let profile: MasterProfile = EMPTY_MASTER_PROFILE;
  let plan: PlanType = 'free';
  let planExpiresAt: string | null = null;
  let paid = false;
  let reservedCredit = false;
  let freeCreditsRemaining = 3;

  const QUOTA_MSG =
    'You have used all 3 lifetime free tailored resumes. Invite a friend (Give 3, Get 3) or upgrade to Apply Pass (₹149/mo) / Placement Season Pass (₹399).';

  if (auth.mode === 'local' || !auth.supabase) {
    const localProf = getLocalProfile();
    profile = localProf.master_profile;
    plan = localProf.plan;
    planExpiresAt = localProf.plan_expires_at;
    paid = isPaidPlan(plan, planExpiresAt);
    freeCreditsRemaining = localProf.free_credits_remaining ?? 3;
    if (!paid) {
      if (freeCreditsRemaining <= 0) {
        return corsJson(request, { error: QUOTA_MSG, quotaExceeded: true }, { status: 429 });
      }
      freeCreditsRemaining = decrementLocalFreeCredit();
      reservedCredit = true;
    }
  } else {
    const { data: profRow } = await auth.supabase
      .from('profiles')
      .select('master_profile, plan, plan_expires_at, free_credits_remaining')
      .eq('user_id', auth.userId)
      .maybeSingle();

    plan = (profRow?.plan as PlanType | undefined) ?? 'free';
    planExpiresAt = (profRow?.plan_expires_at as string | null | undefined) ?? null;
    paid = isPaidPlan(plan, planExpiresAt);
    profile = (profRow?.master_profile as MasterProfile) || EMPTY_MASTER_PROFILE;

    // Atomic credit reservation BEFORE calling Gemini to prevent concurrent free-quota bypass
    if (!paid) {
      const admin = createSupabaseAdminClient() ?? auth.supabase;
      const { data: decremented, error: decErr } = await admin.rpc(
        'decrement_free_credit',
        { p_user_id: auth.userId }
      );
      if (decErr) {
        return corsJson(request, { error: decErr.message }, { status: 500 });
      }
      if (typeof decremented !== 'number') {
        return corsJson(request, { error: QUOTA_MSG, quotaExceeded: true }, { status: 429 });
      }
      freeCreditsRemaining = decremented;
      reservedCredit = true;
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
    // Refund reserved credit if tailoring throws
    if (reservedCredit) {
      if (auth.mode === 'local' || !auth.supabase) {
        incrementLocalFreeCredit();
      } else {
        const admin = createSupabaseAdminClient() ?? auth.supabase;
        const { data: cur } = await admin
          .from('profiles')
          .select('free_credits_remaining')
          .eq('user_id', auth.userId)
          .maybeSingle();
        const curVal =
          typeof cur?.free_credits_remaining === 'number' ? cur.free_credits_remaining : 0;
        await admin
          .from('profiles')
          .update({
            free_credits_remaining: curVal + 1,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', auth.userId);
      }
    }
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

    await auth.supabase.from('usage_logs').insert({
      user_id: auth.userId,
      action: 'tailor',
      job_id: jobId,
    });
    applicationId = inserted?.id ?? null;
  }

  return corsJson(request, {
    tailored,
    applicationId,
    freeCreditsRemaining: paid ? 999 : freeCreditsRemaining,
    isPaid: paid,
    usedFallback,
  });
}
