import { EMPTY_MASTER_PROFILE, type MasterProfile } from '@fresher-ats/shared';
import { corsJson, corsPreflight } from '@/lib/cors';
import { resolveAuthContext } from '@/lib/supabase-server';
import { getLocalProfile } from '@/lib/local-store';
import { draftGroundedAnswer } from '@/lib/llm';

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
  if (auth.mode === 'local' || !auth.supabase) {
    profile = getLocalProfile().master_profile;
  } else {
    const { data } = await auth.supabase
      .from('profiles')
      .select('master_profile')
      .eq('user_id', auth.userId)
      .maybeSingle();
    profile = (data?.master_profile || EMPTY_MASTER_PROFILE) as MasterProfile;
  }

  const { answer, usedFallback } = await draftGroundedAnswer({
    profile,
    jdText: body.jdText ?? '',
    question,
    companyName: body.companyName,
  });

  return corsJson(request, { answer, usedFallback });
}
