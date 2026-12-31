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

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { sessionId?: string; answer?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const sessionId = (body.sessionId ?? '').trim();
  const answer = (body.answer ?? '').trim().slice(0, 4000);
  if (!sessionId || !answer) {
    return NextResponse.json(
      { error: 'sessionId and non-empty answer are required.' },
      { status: 400 }
    );
  }

  if (auth.mode === 'local' || !auth.supabase) {
    return NextResponse.json(
      { error: 'Supabase session required for persistent multi-turn interviews.' },
      { status: 400 }
    );
  }

  const { data: sessionRow, error: fetchErr } = await auth.supabase
    .from('interview_sessions')
    .select('*')
    .eq('id', sessionId)
    .eq('user_id', auth.userId)
    .maybeSingle();

  if (fetchErr || !sessionRow) {
    return NextResponse.json({ error: 'Interview session not found.' }, { status: 404 });
  }

  const session = sessionRow as InterviewSessionRecord;
  const existingMsgs: InterviewTurnMessage[] = Array.isArray(session.messages)
    ? session.messages
    : [];
  const candidateTurns = existingMsgs.filter((m) => m.role === 'candidate').length;

  const ent = await loadUserEntitlements(auth);
  const unlocked = hasPlacementComplete(ent.plan, ent.planExpiresAt);

  // Enforce 1-question limit cleanly on non-Placement-Complete sample sessions
  if ((session.is_sample || !unlocked) && candidateTurns >= 1) {
    return NextResponse.json(
      {
        locked: true,
        requiredPlan: 'placement_complete',
        upgradeUrl: '/pricing?plan=placement_complete',
        error:
          'You completed your 1 proctored sample question! Unlock unlimited dynamic Basic / Medium / Hard mock interviews with Placement Complete (₹599).',
      },
      { status: 403 }
    );
  }

  const profile: UnifiedMasterProfile = normalizeUnifiedProfile(
    ent.profile as Partial<UnifiedMasterProfile>
  );

  const candidateMsg: InterviewTurnMessage = {
    role: 'candidate',
    content: answer,
    timestamp: new Date().toISOString(),
  };

  const historyWithAnswer = [...existingMsgs, candidateMsg];

  try {
    const difficulty: InterviewDifficulty =
      session.difficulty === 'basic' || session.difficulty === 'hard'
        ? session.difficulty
        : 'medium';

    const turn = await runInterviewTurn({
      targetRole: session.target_role,
      companyName: session.company_name,
      jdText: session.jd_text,
      roundMode: session.round_mode as InterviewRoundMode,
      difficulty,
      questionsAsked: session.questions_asked,
      isSample: session.is_sample || !unlocked,
      messages: historyWithAnswer,
      profile,
    });

    const interviewerMsg: InterviewTurnMessage = {
      role: 'interviewer',
      content: turn.reply,
      questionNumber: turn.nextQuestionsAsked,
      isFollowUp: turn.isFollowUp,
      topic: turn.topic,
      feedback: turn.instantFeedback,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...historyWithAnswer, interviewerMsg];
    const nextStatus = session.is_sample ? 'completed' : session.status;

    const { data: updated, error: updateErr } = await auth.supabase
      .from('interview_sessions')
      .update({
        messages: nextMessages,
        questions_asked: turn.nextQuestionsAsked,
        status: nextStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', session.id)
      .eq('user_id', auth.userId)
      .select('*')
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({
      session: updated as InterviewSessionRecord,
      lastReply: interviewerMsg,
      shouldConclude: turn.shouldConclude,
      sampleCompleted: session.is_sample,
      instantFeedback: turn.instantFeedback ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Interviewer AI failed to process your answer.',
      },
      { status: 502 }
    );
  }
}
