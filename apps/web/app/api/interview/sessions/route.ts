import { NextResponse } from 'next/server';
import { runInterviewTurn } from '@/lib/career-llm';
import {
  normalizeUnifiedProfile,
  type InterviewDifficulty,
  type InterviewRoundMode,
  type InterviewSessionRecord,
  type InterviewTurnMessage,
  type UnifiedMasterProfile,
} from '@/lib/career-types';
import { hasPlacementComplete } from '@/lib/plan-gates';
import { resolveAuthContext } from '@/lib/supabase-server';
import { loadUserEntitlements } from '@/lib/trial';

const VALID_MODES = new Set<InterviewRoundMode>([
  'full_mix',
  'project_deep_dive',
  'technical',
  'hr_behavioral',
]);
const VALID_DIFFICULTIES = new Set<InterviewDifficulty>(['basic', 'medium', 'hard']);

export async function GET(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (auth.mode === 'local' || !auth.supabase) {
    return NextResponse.json({ sessions: [], unlocked: true, mode: 'local' });
  }

  const ent = await loadUserEntitlements(auth);
  const unlocked = hasPlacementComplete(ent.plan, ent.planExpiresAt);

  const { data, error } = await auth.supabase
    .from('interview_sessions')
    .select('*')
    .eq('user_id', auth.userId)
    .order('created_at', { ascending: false })
    .limit(25);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    sessions: (data ?? []) as InterviewSessionRecord[],
    unlocked,
    plan: ent.plan,
    mode: 'supabase',
  });
}

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json(
      { error: 'Please sign in to start a proctored AI Mock Interview.' },
      { status: 401 }
    );
  }

  let body: {
    targetRole?: string;
    companyName?: string;
    jdText?: string;
    jobId?: string | null;
    roundMode?: InterviewRoundMode;
    difficulty?: InterviewDifficulty;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const ent = await loadUserEntitlements(auth);
  const profile: UnifiedMasterProfile = normalizeUnifiedProfile(
    ent.profile as Partial<UnifiedMasterProfile>
  );

  const targetRole =
    (body.targetRole ?? '').trim().slice(0, 140) ||
    profile.basics.targetRole ||
    'Software Engineer Fresher';
  const companyName = (body.companyName ?? '').trim().slice(0, 120);
  const jdText = (body.jdText ?? '').trim().slice(0, 6000);
  const roundMode: InterviewRoundMode =
    body.roundMode && VALID_MODES.has(body.roundMode) ? body.roundMode : 'full_mix';
  const difficulty: InterviewDifficulty =
    body.difficulty && VALID_DIFFICULTIES.has(body.difficulty) ? body.difficulty : 'medium';

  // STRICT PLAN GATE: Only active Placement Complete (₹599) unlocks full dynamic mock interviews.
  // Free, Starter (₹99), and Pro Apply (₹299) get strictly 1 proctored sample question.
  const unlocked = hasPlacementComplete(ent.plan, ent.planExpiresAt);
  const isSample = !unlocked;
  // 0 denotes dynamic adaptive length (no fixed 6-question cap)
  const totalQuestions = isSample ? 1 : 0;

  try {
    const opener = await runInterviewTurn({
      targetRole,
      companyName,
      jdText,
      roundMode,
      difficulty,
      questionsAsked: 0,
      isSample,
      messages: [],
      profile,
    });

    const firstMsg: InterviewTurnMessage = {
      role: 'interviewer',
      content: opener.reply,
      questionNumber: 1,
      isFollowUp: false,
      topic: opener.topic,
      timestamp: new Date().toISOString(),
    };

    if (auth.mode === 'local' || !auth.supabase) {
      const now = new Date().toISOString();
      const localSession: InterviewSessionRecord = {
        id: `mock-${Date.now()}`,
        user_id: auth.userId,
        job_id: body.jobId ?? null,
        company_name: companyName,
        target_role: targetRole,
        jd_text: jdText,
        round_mode: roundMode,
        difficulty,
        total_questions: totalQuestions,
        questions_asked: 1,
        is_sample: isSample,
        status: 'in_progress',
        messages: [firstMsg],
        scorecard: null,
        overall_score: null,
        created_at: now,
        updated_at: now,
      };
      return NextResponse.json({ session: localSession, unlocked }, { status: 201 });
    }

    const { data, error } = await auth.supabase
      .from('interview_sessions')
      .insert({
        user_id: auth.userId,
        job_id: body.jobId ?? null,
        company_name: companyName,
        target_role: targetRole,
        jd_text: jdText,
        round_mode: roundMode,
        difficulty,
        total_questions: totalQuestions,
        questions_asked: 1,
        is_sample: isSample,
        status: 'in_progress',
        messages: [firstMsg],
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { session: data as InterviewSessionRecord, unlocked },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Could not start AI mock interview session.',
      },
      { status: 502 }
    );
  }
}
