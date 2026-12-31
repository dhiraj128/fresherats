import { NextResponse } from 'next/server';
import { evaluateInterviewSession } from '@/lib/career-llm';
import {
  buildProctoringReport,
  normalizeUnifiedProfile,
  PROCTORING_PENALTIES,
  type InterviewRoundMode,
  type InterviewSessionRecord,
  type InterviewTurnMessage,
  type ProctoringEvent,
  type ProctoringEventType,
  type ProctoringReport,
  type UnifiedMasterProfile,
} from '@/lib/career-types';
import { resolveAuthContext } from '@/lib/supabase-server';
import { loadUserEntitlements } from '@/lib/trial';

const VALID_EVENT_TYPES = new Set<ProctoringEventType>(
  Object.keys(PROCTORING_PENALTIES) as ProctoringEventType[]
);

function sanitizeProctoringReport(raw: unknown): ProctoringReport | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as {
    vision_mode?: string;
    events?: Array<{ type?: string; label?: string; penalty?: number; timestamp?: string }>;
  };
  const visionMode: ProctoringReport['vision_mode'] =
    obj.vision_mode === 'mediapipe' ||
    obj.vision_mode === 'browser_face_detector' ||
    obj.vision_mode === 'hardware_only'
      ? obj.vision_mode
      : 'hardware_only';

  const events: ProctoringEvent[] = [];
  if (Array.isArray(obj.events)) {
    for (const item of obj.events.slice(-100)) {
      const t = String(item?.type ?? '') as ProctoringEventType;
      if (!VALID_EVENT_TYPES.has(t)) continue;
      events.push({
        type: t,
        label: String(item?.label ?? t.replace(/_/g, ' ')).slice(0, 120),
        penalty: PROCTORING_PENALTIES[t],
        timestamp:
          typeof item?.timestamp === 'string' && item.timestamp.length <= 40
            ? item.timestamp
            : new Date().toISOString(),
      });
    }
  }
  return buildProctoringReport(events, visionMode);
}

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { sessionId?: string; proctoringReport?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const sanitizedProctoring = sanitizeProctoringReport(body.proctoringReport);

  const sessionId = (body.sessionId ?? '').trim();
  if (!sessionId) {
    return NextResponse.json({ error: 'sessionId is required.' }, { status: 400 });
  }

  if (auth.mode === 'local' || !auth.supabase) {
    return NextResponse.json(
      { error: 'Supabase session required to evaluate and store scorecards.' },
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
  const messages: InterviewTurnMessage[] = Array.isArray(session.messages)
    ? session.messages
    : [];

  if (session.scorecard) {
    if (sanitizedProctoring && !session.proctoring_report) {
      const { data: patched } = await auth.supabase
        .from('interview_sessions')
        .update({
          proctoring_report: sanitizedProctoring,
          updated_at: new Date().toISOString(),
        })
        .eq('id', session.id)
        .eq('user_id', auth.userId)
        .select('*')
        .single();
      return NextResponse.json({
        session: (patched ?? session) as InterviewSessionRecord,
        scorecard: session.scorecard,
        proctoringReport: sanitizedProctoring,
        cached: true,
      });
    }
    return NextResponse.json({
      session,
      scorecard: session.scorecard,
      proctoringReport: session.proctoring_report ?? null,
      cached: true,
    });
  }

  if (!messages.some((m) => m.role === 'candidate')) {
    return NextResponse.json(
      { error: 'Please answer at least one question before generating a scorecard.' },
      { status: 400 }
    );
  }

  const ent = await loadUserEntitlements(auth);
  const profile: UnifiedMasterProfile = normalizeUnifiedProfile(
    ent.profile as Partial<UnifiedMasterProfile>
  );

  try {
    const scorecard = await evaluateInterviewSession({
      targetRole: session.target_role,
      companyName: session.company_name,
      roundMode: session.round_mode as InterviewRoundMode,
      messages,
      profile,
    });

    const finalProctoring =
      sanitizedProctoring ?? session.proctoring_report ?? buildProctoringReport([], 'hardware_only');

    const { data: updated, error: updateErr } = await auth.supabase
      .from('interview_sessions')
      .update({
        scorecard,
        overall_score: scorecard.overall,
        proctoring_report: finalProctoring,
        status: 'completed',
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
      scorecard,
      proctoringReport: finalProctoring,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Could not generate interview scorecard.',
      },
      { status: 502 }
    );
  }
}
