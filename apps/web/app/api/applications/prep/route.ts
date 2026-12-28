import {
  EMPTY_MASTER_PROFILE,
  canAccessInterviewPrep,
  type ApplicationRecord,
  type InterviewPrepKit,
  type MasterProfile,
} from '@fresher-ats/shared';
import { corsJson, corsPreflight } from '@/lib/cors';
import { resolveAuthContext } from '@/lib/supabase-server';
import { getLocalProfile, listLocalApplications } from '@/lib/local-store';
import { generateInterviewPrepKit, generateMorePrepQuestions } from '@/lib/llm';

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  let body: {
    applicationId?: string;
    mode?: 'initial' | 'more';
    round?: 'role' | 'project' | 'hr';
    existingQuestions?: string[];
  };
  try {
    body = await request.json();
  } catch {
    return corsJson(request, { error: 'Invalid JSON payload' }, { status: 400 });
  }

  const appId = body.applicationId?.trim();
  if (!appId) {
    return corsJson(request, { error: 'applicationId is required' }, { status: 400 });
  }

  const isMoreMode = body.mode === 'more';
  const round: 'role' | 'project' | 'hr' =
    body.round === 'project' || body.round === 'hr' ? body.round : 'role';
  const existingQuestions = Array.isArray(body.existingQuestions)
    ? body.existingQuestions.map((q) => String(q).trim()).filter(Boolean)
    : [];

  if (auth.mode === 'local' || !auth.supabase) {
    const app = listLocalApplications().find((a) => a.id === appId);
    if (!app) {
      return corsJson(request, { error: 'Application not found' }, { status: 404 });
    }
    if (isMoreMode) {
      const { newQuestions, usedFallback } = await generateMorePrepQuestions({
        profile: getLocalProfile().master_profile,
        tailored: app.tailored_resume,
        companyName: app.company_name,
        jobTitle: app.job_title,
        round,
        existingQuestions,
      });
      return corsJson(request, { newQuestions, usedFallback, unlocked: true });
    }
    const { prepKit, usedFallback } = await generateInterviewPrepKit({
      profile: getLocalProfile().master_profile,
      tailored: app.tailored_resume,
      companyName: app.company_name,
      jobTitle: app.job_title,
    });
    return corsJson(request, { prepKit, usedFallback, unlocked: true });
  }

  const [{ data: profRow }, { data: appRow }] = await Promise.all([
    auth.supabase
      .from('profiles')
      .select('master_profile, plan, plan_expires_at')
      .eq('user_id', auth.userId)
      .maybeSingle(),
    auth.supabase
      .from('applications')
      .select('*')
      .eq('id', appId)
      .eq('user_id', auth.userId)
      .maybeSingle(),
  ]);

  if (!appRow) {
    return corsJson(request, { error: 'Application not found' }, { status: 404 });
  }

  const application = appRow as ApplicationRecord;
  const hasAccess = canAccessInterviewPrep(
    profRow?.plan as string | undefined,
    profRow?.plan_expires_at as string | undefined
  );

  if (!hasAccess) {
    return corsJson(
      request,
      {
        locked: true,
        error:
          'Full 5-Tab AI Interview Prep Kit is included in Placement Complete (₹599 — 50% OFF ₹1,199, one-time for 3 months).',
      },
      { status: 403 }
    );
  }

  // Pull role_category from linked job when available for accurate domain adaptation
  let roleCategory = application.interview_prep?.roleCategory ?? '';
  if (!roleCategory && application.job_id) {
    const { data: jobMeta } = await auth.supabase
      .from('jobs')
      .select('role_category')
      .eq('id', application.job_id)
      .maybeSingle();
    if (jobMeta?.role_category) roleCategory = String(jobMeta.role_category);
  }

  const profile = (profRow?.master_profile as MasterProfile) || EMPTY_MASTER_PROFILE;

  // ── Live Drill Mode: generate 5 brand-new non-repeating questions & append ──
  if (isMoreMode) {
    const currentKit: InterviewPrepKit = application.interview_prep ?? {
      projectGrillQuestions: [],
      missingSkillDefense: [],
      sixtySecondPitch: '',
      referralDm: '',
      generatedAt: new Date().toISOString(),
    };

    const existingList =
      existingQuestions.length > 0
        ? existingQuestions
        : round === 'project'
          ? (currentKit.projectGrill ?? []).map((q) => q.question)
          : round === 'hr'
            ? (currentKit.hrBehavioral ?? []).map((q) => q.question)
            : (currentKit.roleScenarioQuestions ?? []).map((q) => q.question);

    const { newQuestions, usedFallback } = await generateMorePrepQuestions({
      profile,
      tailored: application.tailored_resume,
      companyName: application.company_name,
      jobTitle: application.job_title,
      roleCategory,
      round,
      existingQuestions: existingList,
    });

    const updatedKit: InterviewPrepKit = { ...currentKit };
    if (round === 'project') {
      const base =
        currentKit.projectGrill?.length
          ? currentKit.projectGrill
          : (currentKit.projectGrillQuestions || []).map((q) => ({
              question: q.question,
              difficulty: 'Tricky' as const,
              whatInterviewerTests: 'Depth of ownership & execution.',
              modelAnswer: q.howToAnswer,
            }));
      updatedKit.projectGrill = [...base, ...newQuestions];
      updatedKit.projectGrillQuestions = updatedKit.projectGrill.map((q) => ({
        question: q.question,
        howToAnswer: q.modelAnswer,
      }));
    } else if (round === 'hr') {
      updatedKit.hrBehavioral = [...(currentKit.hrBehavioral ?? []), ...newQuestions];
    } else {
      updatedKit.roleScenarioQuestions = [
        ...(currentKit.roleScenarioQuestions ?? []),
        ...newQuestions,
      ];
    }

    await auth.supabase
      .from('applications')
      .update({ interview_prep: updatedKit, updated_at: new Date().toISOString() })
      .eq('id', appId)
      .eq('user_id', auth.userId);

    return corsJson(request, {
      newQuestions,
      prepKit: updatedKit,
      usedFallback,
      unlocked: true,
    });
  }

  // Return cached structured v2 kit if already generated
  if (application.interview_prep?.roleScenarioQuestions?.length) {
    return corsJson(request, {
      prepKit: application.interview_prep,
      cached: true,
      unlocked: true,
    });
  }

  const { prepKit, usedFallback } = await generateInterviewPrepKit({
    profile,
    tailored: application.tailored_resume,
    companyName: application.company_name,
    jobTitle: application.job_title,
    roleCategory,
  });

  await auth.supabase
    .from('applications')
    .update({ interview_prep: prepKit, updated_at: new Date().toISOString() })
    .eq('id', appId)
    .eq('user_id', auth.userId);

  return corsJson(request, { prepKit, usedFallback, unlocked: true });
}
