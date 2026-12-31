import { NextResponse } from 'next/server';
import { runInterviewTurn } from '@/lib/career-llm';
import {
  normalizeUnifiedProfile,
  type InterviewRoundMode,
  type InterviewSessionRecord,
  type InterviewTurnMessage,
  type UnifiedMasterProfile,
} from '@/lib/career-types';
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

  // Enforce 1-question limit cleanly on sample sessions
  if (session.is_sample && candidateTurns >= 1) {
    return NextResponse.json(
      {
        locked: true,
        upgradeUrl: '/pricing',
        error:
          'You completed your free sample question! Unlock full unlimited adaptive AI mock interviews with the 1-Month Plan.',
      },
      { status: 403 }
    );
  }

  const ent = await loadUserEntitlements(auth);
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
    const turn = await runInterviewTurn({
      targetRole: session.target_role,
      companyName: session.company_name,
      jdText: session.jd_text,
      roundMode: session.round_mode as InterviewRoundMode,
      totalQuestions: session.total_questions,
      questionsAsked: session.questions_asked,
      isSample: session.is_sample,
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
