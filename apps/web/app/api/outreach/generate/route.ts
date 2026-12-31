import { NextResponse } from 'next/server';
import { EMPTY_MASTER_PROFILE } from '@fresher-ats/shared';
import { generateOutreachMessages } from '@/lib/career-llm';
import {
  normalizeUnifiedProfile,
  type UnifiedMasterProfile,
} from '@/lib/career-types';
import { hasPlacementComplete } from '@/lib/plan-gates';
import { createSupabasePublicClient, resolveAuthContext } from '@/lib/supabase-server';
import {
  consumeUsageAtomically,
  loadUserEntitlements,
  refundUsageLog,
} from '@/lib/trial';

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json(
      {
        error: 'Please sign in to generate personalized Referral DMs & Cold Recruiter Emails.',
        upgradeUrl: '/login',
      },
      { status: 401 }
    );
  }

  let body: {
    jobId?: string;
    companyName?: string;
    jobTitle?: string;
    roleCategory?: string;
    applyUrl?: string;
    jdText?: string;
    variationSeed?: string;
    inlineContext?: {
      name?: string;
      college?: string;
      role?: string;
      skills?: string;
      project?: string;
      linkedin?: string;
      github?: string;
      portfolio?: string;
    };
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const ent = await loadUserEntitlements(auth);
  const unlocked = hasPlacementComplete(ent.plan, ent.planExpiresAt);
  let consumedLogId: string | null = null;
  let previewUsed = false;

  // STRICT PLAN GATE: 1 lifetime free preview across non-Placement-Complete tiers, then ₹599 required.
  if (!unlocked && auth.mode === 'supabase') {
    const quota = await consumeUsageAtomically({
      auth,
      action: 'outreach',
      limit: 1,
      since: null,
      jobId: body.jobId ?? null,
    });
    if (!quota.allowed) {
      return NextResponse.json(
        {
          locked: true,
          requiredPlan: 'placement_complete',
          upgradeUrl: '/pricing?plan=placement_complete',
          error:
            'You used your 1 free Outreach Studio preview. Upgrade to Placement Complete (₹599 / 3 months) for unlimited Referral DMs & Cold Recruiter Emails.',
        },
        { status: 403 }
      );
    }
    consumedLogId = quota.logId;
    previewUsed = true;
  }

  let companyName = (body.companyName ?? '').trim().slice(0, 120);
  let jobTitle = (body.jobTitle ?? '').trim().slice(0, 160);
  let roleCategory = (body.roleCategory ?? '').trim().slice(0, 80);
  let applyUrl = (body.applyUrl ?? '').trim().slice(0, 500);
  let jdText = (body.jdText ?? '').trim().slice(0, 8000);

  if (body.jobId) {
    const pub = createSupabasePublicClient();
    if (pub) {
      const { data: jobRow } = await pub
        .from('jobs')
        .select('company_name, title, role_category, apply_url, jd_text')
        .eq('id', body.jobId)
        .maybeSingle();
      if (jobRow) {
        companyName = companyName || String(jobRow.company_name || '');
        jobTitle = jobTitle || String(jobRow.title || '');
        roleCategory = roleCategory || String(jobRow.role_category || '');
        applyUrl = applyUrl || String(jobRow.apply_url || '');
        jdText = jdText || String(jobRow.jd_text || '');
      }
    }
  }

  if (!companyName || !jobTitle) {
    await refundUsageLog(consumedLogId);
    return NextResponse.json(
      { error: 'Company name and job title are required.' },
      { status: 400 }
    );
  }

  const profile: UnifiedMasterProfile = normalizeUnifiedProfile(
    (ent.profile ?? EMPTY_MASTER_PROFILE) as Partial<UnifiedMasterProfile>
  );

  try {
    const result = await generateOutreachMessages({
      companyName,
      jobTitle,
      roleCategory,
      applyUrl,
      jdText: jdText || `${jobTitle} at ${companyName}`,
      profile,
      inlineContext: body.inlineContext,
      variationSeed: body.variationSeed,
    });
    return NextResponse.json({
      outreach: result,
      previewUsed,
      unlocked,
      hasSavedProfile: Boolean(
        profile.basics.fullName?.trim() ||
          profile.projects.length > 0 ||
          profile.skills.languages.length > 0 ||
          profile.skills.tools.length > 0
      ),
    });
  } catch (err) {
    await refundUsageLog(consumedLogId);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Could not generate outreach messages.',
      },
      { status: 502 }
    );
  }
}
