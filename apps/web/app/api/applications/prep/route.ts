import {
  EMPTY_MASTER_PROFILE,
  canAccessInterviewPrep,
  type ApplicationRecord,
  type MasterProfile,
} from '@fresher-ats/shared';
import { corsJson, corsPreflight } from '@/lib/cors';
import { resolveAuthContext } from '@/lib/supabase-server';
import { getLocalProfile, listLocalApplications } from '@/lib/local-store';
import { generateInterviewPrepKit } from '@/lib/llm';

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  let body: { applicationId?: string };
  try {
    body = await request.json();
  } catch {
    return corsJson(request, { error: 'Invalid JSON payload' }, { status: 400 });
  }

  const appId = body.applicationId?.trim();
  if (!appId) {
    return corsJson(request, { error: 'applicationId is required' }, { status: 400 });
  }

  if (auth.mode === 'local' || !auth.supabase) {
    const app = listLocalApplications().find((a) => a.id === appId);
    if (!app) {
      return corsJson(request, { error: 'Application not found' }, { status: 404 });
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
          'Role Interview Prep Kit is included in Placement Complete (₹599 one-time for 3 months).',
      },
      { status: 403 }
    );
  }

  if (application.interview_prep) {
    return corsJson(request, {
      prepKit: application.interview_prep,
      cached: true,
      unlocked: true,
    });
  }

  const { prepKit, usedFallback } = await generateInterviewPrepKit({
    profile: (profRow?.master_profile as MasterProfile) || EMPTY_MASTER_PROFILE,
    tailored: application.tailored_resume,
    companyName: application.company_name,
    jobTitle: application.job_title,
  });

  await auth.supabase
    .from('applications')
    .update({ interview_prep: prepKit, updated_at: new Date().toISOString() })
    .eq('id', appId)
    .eq('user_id', auth.userId);

  return corsJson(request, { prepKit, usedFallback, unlocked: true });
}
