import { FREE_TRIAL_QA_LIMIT } from '@fresher-ats/shared';
import { corsJson, corsPreflight } from '@/lib/cors';
import { resolveAuthContext } from '@/lib/supabase-server';
import { recordLocalUsage } from '@/lib/local-store';
import { draftGroundedAnswer } from '@/lib/llm';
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

  const ent = await loadUserEntitlements(auth);
  const paid = ent.isPaid;
  let reservedLogId: string | null = null;
  let usedAfter = ent.qaUsed;

  if (!paid && ent.trial.isExpired) {
    return buildTrialLimitResponse(request, 'trial_expired', ent.trial);
  }

  if (auth.mode === 'local' || !auth.supabase) {
    if (!paid && ent.qaUsed >= FREE_TRIAL_QA_LIMIT) {
      return buildTrialLimitResponse(request, 'qa_limit', ent.trial);
    }
  } else {
    try {
      const consumed = await consumeUsageAtomically({
        auth,
        action: 'answer_question',
        limit: paid ? null : FREE_TRIAL_QA_LIMIT,
        since: null,
        jobId: null,
      });
      if (!consumed.allowed) {
        return buildTrialLimitResponse(request, 'qa_limit', ent.trial);
      }
      reservedLogId = consumed.logId;
      usedAfter = consumed.usedCount;
    } catch (err) {
      return corsJson(
        request,
        { error: err instanceof Error ? err.message : 'Q&A quota check failed.' },
        { status: 500 }
      );
    }
  }

  let answer = '';
  let usedFallback = false;
  try {
    const drafted = await draftGroundedAnswer({
      profile: ent.profile,
      jdText: body.jdText ?? '',
      question,
      companyName: body.companyName,
    });
    answer = drafted.answer;
    usedFallback = drafted.usedFallback;
  } catch (err) {
    await refundUsageLog(reservedLogId);
    return corsJson(
      request,
      { error: err instanceof Error ? err.message : 'Could not draft answer.' },
      { status: 500 }
    );
  }

  if (auth.mode === 'local' || !auth.supabase) {
    recordLocalUsage('answer_question', null);
    usedAfter = ent.qaUsed + 1;
  }

  return corsJson(request, {
    answer,
    usedFallback,
    isPaid: paid,
    freeQaRemaining: paid ? 999 : Math.max(0, FREE_TRIAL_QA_LIMIT - usedAfter),
    trial: ent.trial,
  });
}
