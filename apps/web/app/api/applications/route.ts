import {
  computeTrialStatus,
  type ApplicationStatus,
  type TailoredResume,
} from '@fresher-ats/shared';
import { corsJson, corsPreflight } from '@/lib/cors';
import { resolveAuthContext } from '@/lib/supabase-server';
import {
  addLocalApplication,
  listLocalApplications,
  recordLocalUsage,
  updateLocalApplicationStatus,
} from '@/lib/local-store';
import {
  buildTrialLimitResponse,
  consumeUsageAtomically,
  loadUserEntitlements,
  refundUsageLog,
} from '@/lib/trial';

const VALID_STATUSES = new Set<ApplicationStatus>([
  'saved',
  'applied',
  'assessment',
  'interview',
  'rejected',
  'offer',
]);

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  const ent = await loadUserEntitlements(auth);

  if (auth.mode === 'local' || !auth.supabase) {
    return corsJson(request, {
      applications: listLocalApplications(),
      trial: ent.trial,
      mode: 'local',
    });
  }

  const { data, error } = await auth.supabase
    .from('applications')
    .select('*')
    .eq('user_id', auth.userId)
    .order('created_at', { ascending: false });

  if (error) {
    return corsJson(request, { error: error.message }, { status: 500 });
  }

  return corsJson(request, {
    applications: data ?? [],
    trial: ent.trial,
    mode: 'supabase',
  });
}

/**
 * POST /api/applications
 * Logs a direct/auto-apply application record and enforces the 14-day / 3 free auto-apply cap
 * (or Starter Pack 25 auto-apply cap) strictly server-side via public.usage_logs.
 */
export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  let body: {
    jobId?: string | null;
    companyName?: string;
    jobTitle?: string;
    applyUrl?: string;
    status?: ApplicationStatus;
    tailoredResume?: TailoredResume;
    applied_date?: string | null;
    follow_up_date?: string | null;
    notes?: string | null;
    company_domain?: string | null;
    dedupe?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return corsJson(request, { error: 'Invalid JSON body' }, { status: 400 });
  }

  const status: ApplicationStatus =
    body.status && VALID_STATUSES.has(body.status) ? body.status : 'applied';
  const companyName = body.companyName?.trim() || 'Target Company';
  const jobTitle = body.jobTitle?.trim() || 'Fresher Role';
  const applyUrl = body.applyUrl?.trim() || 'https://fresherats.app';
  const jobId = body.jobId ?? null;

  const fallbackTailored: TailoredResume = body.tailoredResume ?? {
    targetRoleTitle: jobTitle,
    atsScoreBefore: 0,
    atsScoreAfter: 0,
    matchedKeywords: [],
    missingSkills: [],
    summary: '',
    selectedExperience: [],
    selectedProjects: [],
    prioritizedSkills: { languages: [], frameworks: [], tools: [] },
    coldEmailDraft: '',
  };

  const ent = await loadUserEntitlements(auth);
  let currentTrial = ent.trial;
  let reservedLogId: string | null = null;
  const bonusCredits = (ent.referralBonusAwarded ? 3 : 0) + Math.max(0, ent.totalReferrals) * 3;

  if (status === 'applied') {
    if (!ent.isPaid && currentTrial.isExpired) {
      return buildTrialLimitResponse(request, 'trial_expired', currentTrial);
    }

    if (auth.mode === 'local' || !auth.supabase) {
      if (
        currentTrial.autoApplyLimit !== null &&
        currentTrial.autoAppliesUsed >= currentTrial.autoApplyLimit
      ) {
        return buildTrialLimitResponse(
          request,
          ent.isPaid ? 'plan_limit' : 'auto_apply_limit',
          currentTrial
        );
      }
      recordLocalUsage('auto_apply', jobId);
      currentTrial = computeTrialStatus({
        createdAt: ent.createdAt,
        plan: ent.plan,
        planExpiresAt: ent.planExpiresAt,
        resumesUsed: currentTrial.resumesUsed,
        autoAppliesUsed: currentTrial.autoAppliesUsed + 1,
        bonusResumeCredits: bonusCredits,
      });
    } else {
      try {
        const consumed = await consumeUsageAtomically({
          auth,
          action: 'auto_apply',
          limit: currentTrial.autoApplyLimit,
          since: ent.planWindowStart,
          jobId,
        });
        if (!consumed.allowed) {
          return buildTrialLimitResponse(
            request,
            ent.isPaid ? 'plan_limit' : 'auto_apply_limit',
            currentTrial
          );
        }
        reservedLogId = consumed.logId;
        currentTrial = computeTrialStatus({
          createdAt: ent.createdAt,
          plan: ent.plan,
          planExpiresAt: ent.planExpiresAt,
          resumesUsed: currentTrial.resumesUsed,
          autoAppliesUsed: consumed.usedCount,
          bonusResumeCredits: bonusCredits,
        });
      } catch (err) {
        return corsJson(
          request,
          { error: err instanceof Error ? err.message : 'Auto-apply quota check failed.' },
          { status: 500 }
        );
      }
    }
  }

  if (auth.mode === 'local' || !auth.supabase) {
    const saved = addLocalApplication({
      jobId,
      companyName,
      jobTitle,
      applyUrl,
      tailored: fallbackTailored,
    });
    const updated =
      status === 'saved' ? saved : (updateLocalApplicationStatus(saved.id, status) ?? saved);
    return corsJson(
      request,
      { application: updated, trial: currentTrial, mode: 'local' },
      { status: 201 }
    );
  }

  if (auth.mode === 'supabase' && auth.supabase && body.dedupe && status === 'saved') {
    let dupQuery = auth.supabase
      .from('applications')
      .select('*')
      .eq('user_id', auth.userId);
    if (jobId) {
      dupQuery = dupQuery.eq('job_id', jobId);
    } else {
      dupQuery = dupQuery.eq('apply_url', applyUrl);
    }
    const { data: existingDup } = await dupQuery.limit(1).maybeSingle();
    if (existingDup) {
      return corsJson(
        request,
        { application: existingDup, deduplicated: true, trial: currentTrial, mode: 'supabase' },
        { status: 200 }
      );
    }
  }

  const todayIsoDate = new Date().toISOString().slice(0, 10);
  const { data, error } = await auth.supabase
    .from('applications')
    .insert({
      user_id: auth.userId,
      job_id: jobId,
      company_name: companyName,
      job_title: jobTitle,
      apply_url: applyUrl,
      tailored_resume: fallbackTailored,
      ats_score_before: fallbackTailored.atsScoreBefore,
      ats_score_after: fallbackTailored.atsScoreAfter,
      status,
      cold_email_draft: fallbackTailored.coldEmailDraft || null,
      applied_date:
        body.applied_date !== undefined
          ? body.applied_date || null
          : status === 'applied'
            ? todayIsoDate
            : null,
      follow_up_date: body.follow_up_date || null,
      notes: body.notes?.trim() || null,
      company_domain: body.company_domain?.trim() || null,
    })
    .select('*')
    .single();

  if (error) {
    await refundUsageLog(reservedLogId);
    return corsJson(request, { error: error.message }, { status: 500 });
  }

  return corsJson(
    request,
    { application: data, trial: currentTrial, mode: 'supabase' },
    { status: 201 }
  );
}

/**
 * PATCH /api/applications
 * Preserves full compatibility with Chrome Extension v1.2.3 ("Mark Applied").
 * When transitioning an application from 'saved' -> 'applied', enforces the
 * 14-day / 3 free auto-apply cap (and Starter Pack 25 cap) strictly server-side.
 */
export async function PATCH(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  let body: {
    id?: string;
    status?: ApplicationStatus;
    applied_date?: string | null;
    follow_up_date?: string | null;
    notes?: string | null;
    company_domain?: string | null;
    apply_url?: string;
    job_title?: string;
    company_name?: string;
  };
  try {
    body = await request.json();
  } catch {
    return corsJson(request, { error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body.id) {
    return corsJson(
      request,
      { error: 'Valid application id is required.' },
      { status: 400 }
    );
  }
  if (body.status && !VALID_STATUSES.has(body.status)) {
    return corsJson(
      request,
      { error: 'Invalid application status value.' },
      { status: 400 }
    );
  }

  const ent = await loadUserEntitlements(auth);
  let currentTrial = ent.trial;
  const bonusCredits = (ent.referralBonusAwarded ? 3 : 0) + Math.max(0, ent.totalReferrals) * 3;
  let reservedLogId: string | null = null;

  if (auth.mode === 'local' || !auth.supabase) {
    const existing = listLocalApplications().find((a) => a.id === body.id);
    if (!existing) {
      return corsJson(request, { error: 'Application not found' }, { status: 404 });
    }
    if (body.status === 'applied' && existing.status === 'saved') {
      if (!ent.isPaid && currentTrial.isExpired) {
        return buildTrialLimitResponse(request, 'trial_expired', currentTrial);
      }
      if (
        currentTrial.autoApplyLimit !== null &&
        currentTrial.autoAppliesUsed >= currentTrial.autoApplyLimit
      ) {
        return buildTrialLimitResponse(
          request,
          ent.isPaid ? 'plan_limit' : 'auto_apply_limit',
          currentTrial
        );
      }
      recordLocalUsage('auto_apply', existing.job_id);
      currentTrial = computeTrialStatus({
        createdAt: ent.createdAt,
        plan: ent.plan,
        planExpiresAt: ent.planExpiresAt,
        resumesUsed: currentTrial.resumesUsed,
        autoAppliesUsed: currentTrial.autoAppliesUsed + 1,
        bonusResumeCredits: bonusCredits,
      });
    }

    const updated = body.status ? updateLocalApplicationStatus(body.id, body.status) : existing;
    if (!updated) {
      return corsJson(request, { error: 'Application not found' }, { status: 404 });
    }
    return corsJson(request, { application: updated, trial: currentTrial, mode: 'local' });
  }

  const { data: existing, error: fetchErr } = await auth.supabase
    .from('applications')
    .select('id, status, job_id, applied_date')
    .eq('id', body.id)
    .eq('user_id', auth.userId)
    .maybeSingle();

  if (fetchErr) {
    return corsJson(request, { error: fetchErr.message }, { status: 500 });
  }
  if (!existing) {
    return corsJson(request, { error: 'Application not found' }, { status: 404 });
  }

  if (body.status === 'applied' && existing.status === 'saved') {
    if (!ent.isPaid && currentTrial.isExpired) {
      return buildTrialLimitResponse(request, 'trial_expired', currentTrial);
    }

    try {
      const consumed = await consumeUsageAtomically({
        auth,
        action: 'auto_apply',
        limit: currentTrial.autoApplyLimit,
        since: ent.planWindowStart,
        jobId: (existing.job_id as string | null) ?? null,
      });
      if (!consumed.allowed) {
        return buildTrialLimitResponse(
          request,
          ent.isPaid ? 'plan_limit' : 'auto_apply_limit',
          currentTrial
        );
      }
      reservedLogId = consumed.logId;
      currentTrial = computeTrialStatus({
        createdAt: ent.createdAt,
        plan: ent.plan,
        planExpiresAt: ent.planExpiresAt,
        resumesUsed: currentTrial.resumesUsed,
        autoAppliesUsed: consumed.usedCount,
        bonusResumeCredits: bonusCredits,
      });
    } catch (err) {
      return corsJson(
        request,
        { error: err instanceof Error ? err.message : 'Auto-apply quota check failed.' },
        { status: 500 }
      );
    }
  }

  const patchPayload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (body.status) patchPayload.status = body.status;
  if (body.applied_date !== undefined) {
    patchPayload.applied_date = body.applied_date || null;
  } else if (body.status === 'applied' && !existing.applied_date) {
    patchPayload.applied_date = new Date().toISOString().slice(0, 10);
  }
  if (body.follow_up_date !== undefined) patchPayload.follow_up_date = body.follow_up_date || null;
  if (body.notes !== undefined) patchPayload.notes = body.notes ? body.notes.slice(0, 4000) : null;
  if (body.company_domain !== undefined) patchPayload.company_domain = body.company_domain || null;
  if (body.apply_url?.trim()) patchPayload.apply_url = body.apply_url.trim();
  if (body.job_title?.trim()) patchPayload.job_title = body.job_title.trim();
  if (body.company_name?.trim()) patchPayload.company_name = body.company_name.trim();

  const { data, error } = await auth.supabase
    .from('applications')
    .update(patchPayload)
    .eq('id', body.id)
    .eq('user_id', auth.userId)
    .select('*')
    .single();

  if (error) {
    await refundUsageLog(reservedLogId);
    return corsJson(request, { error: error.message }, { status: 500 });
  }

  return corsJson(request, { application: data, trial: currentTrial, mode: 'supabase' });
}

export async function DELETE(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  let id = (searchParams.get('id') ?? '').trim();
  if (!id) {
    try {
      const body = (await request.json()) as { id?: string };
      id = (body?.id ?? '').trim();
    } catch {
      // Ignore empty body
    }
  }
  if (!id) {
    return corsJson(request, { error: 'Application id is required.' }, { status: 400 });
  }

  if (auth.mode === 'local' || !auth.supabase) {
    return corsJson(request, { ok: true, id, mode: 'local' });
  }

  const { error } = await auth.supabase
    .from('applications')
    .delete()
    .eq('id', id)
    .eq('user_id', auth.userId);

  if (error) {
    return corsJson(request, { error: error.message }, { status: 500 });
  }

  return corsJson(request, { ok: true, id, mode: 'supabase' });
}
