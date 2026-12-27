import { EMPTY_MASTER_PROFILE, isPaidPlan, type MasterProfile } from '@fresher-ats/shared';
import { corsJson, corsPreflight } from '@/lib/cors';
import { createSupabaseAdminClient, resolveAuthContext } from '@/lib/supabase-server';
import { countLocalUsage, getLocalProfile, recordLocalUsage } from '@/lib/local-store';
import { draftGroundedAnswer } from '@/lib/llm';

const FREE_QA_LIMIT = 3;

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  let body: { question?: string; jdText?: string; companyName?: string };
  try {
    body = await request.json();
  } catch {
    return corsJson(request, { error: 'Invalid JSON body' }, { status: 400 });
  }

  const question = body.question?.trim() ?? '';
  if (!question) {
    return corsJson(request, { error: 'Question is required' }, { status: 400 });
  }

  let profile: MasterProfile = EMPTY_MASTER_PROFILE;
  let paid = false;
  let usedFreeCount = 0;

  if (auth.mode === 'local' || !auth.supabase) {
    const localProf = getLocalProfile();
    profile = localProf.master_profile;
    paid = isPaidPlan(localProf.plan, localProf.plan_expires_at);
    if (!paid) {
      usedFreeCount = countLocalUsage('answer_question');
      if (usedFreeCount >= FREE_QA_LIMIT) {
        return corsJson(
          request,
          {
            error:
              'You have used all 3 free trial Q&A drafts. Upgrade to Apply Pass (₹149/mo) or Placement Season Pass (₹399) for unlimited grounded answers.',
            upgradeRequired: true,
          },
          { status: 403 }
        );
      }
    }
  } else {
    const { data: profRow } = await auth.supabase
      .from('profiles')
      .select('master_profile, plan, plan_expires_at')
      .eq('user_id', auth.userId)
      .maybeSingle();

    profile = (profRow?.master_profile || EMPTY_MASTER_PROFILE) as MasterProfile;
    paid = isPaidPlan(
      profRow?.plan as string | undefined,
      profRow?.plan_expires_at as string | undefined
    );

    if (!paid) {
      const admin = createSupabaseAdminClient() ?? auth.supabase;
      const { count } = await admin
        .from('usage_logs')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', auth.userId)
        .eq('action', 'answer_question');

      usedFreeCount = count ?? 0;
      if (usedFreeCount >= FREE_QA_LIMIT) {
        return corsJson(
          request,
          {
            error:
              'You have used all 3 free trial Q&A drafts. Upgrade to Apply Pass (₹149/mo) or Placement Season Pass (₹399) for unlimited grounded answers.',
            upgradeRequired: true,
          },
          { status: 403 }
        );
      }
    }
  }

  const { answer, usedFallback } = await draftGroundedAnswer({
    profile,
    jdText: body.jdText ?? '',
    question,
    companyName: body.companyName,
  });

  if (auth.mode === 'local' || !auth.supabase) {
    recordLocalUsage('answer_question', null);
  } else {
    const admin = createSupabaseAdminClient() ?? auth.supabase;
    await admin.from('usage_logs').insert({
      user_id: auth.userId,
      action: 'answer_question',
      job_id: null,
    });
  }

  return corsJson(request, {
    answer,
    usedFallback,
    isPaid: paid,
    freeQaRemaining: paid ? 999 : Math.max(0, FREE_QA_LIMIT - (usedFreeCount + 1)),
  });
}
