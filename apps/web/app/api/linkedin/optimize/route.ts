import { NextResponse } from 'next/server';
import { EMPTY_MASTER_PROFILE } from '@fresher-ats/shared';
import { optimizeLinkedInProfile } from '@/lib/career-llm';
import {
  normalizeUnifiedProfile,
  type UnifiedMasterProfile,
} from '@/lib/career-types';
import { extractTextFromPdfBuffer } from '@/lib/pdf-extract';
import { hasProOrComplete } from '@/lib/plan-gates';
import { resolveAuthContext } from '@/lib/supabase-server';
import {
  consumeUsageAtomically,
  loadUserEntitlements,
  refundUsageLog,
} from '@/lib/trial';

const MAX_PDF_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json(
      { error: 'Please sign in to optimize your LinkedIn profile.' },
      { status: 401 }
    );
  }

  const ent = await loadUserEntitlements(auth);
  const unlocked = hasProOrComplete(ent.plan, ent.planExpiresAt);
  const savedProfile: UnifiedMasterProfile = normalizeUnifiedProfile(
    (ent.profile ?? EMPTY_MASTER_PROFILE) as Partial<UnifiedMasterProfile>
  );

  // Parse request payload FIRST so invalid/corrupt PDFs return 400/422 without wasting the free preview
  const contentType = request.headers.get('content-type') || '';
  let rawProfileText = '';
  let targetRole = savedProfile.basics.targetRole || 'Software Engineer';
  let extractedChars: number | undefined;

  if (contentType.includes('multipart/form-data')) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: 'Invalid form-data upload payload.' },
        { status: 400 }
      );
    }

    const file = formData.get('file');
    const roleField = String(formData.get('targetRole') ?? '').trim();
    if (roleField) targetRole = roleField.slice(0, 120);

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'Please upload your LinkedIn "Save to PDF" export file.' },
        { status: 400 }
      );
    }

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      return NextResponse.json(
        { error: 'Only PDF files are supported for LinkedIn export upload.' },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        { error: 'PDF must be non-empty and under 5 MB.' },
        { status: 400 }
      );
    }

    try {
      const buffer = await file.arrayBuffer();
      const parsed = await extractTextFromPdfBuffer(buffer);
      if (!parsed.text || parsed.text.length < 40) {
        return NextResponse.json(
          {
            error:
              'Could not extract selectable text from this PDF (it may be scanned or image-only). Please export directly from LinkedIn ("More → Save to PDF") or paste your profile text instead.',
          },
          { status: 422 }
        );
      }
      rawProfileText = parsed.text;
      extractedChars = parsed.text.length;
    } catch {
      return NextResponse.json(
        {
          error:
            'This PDF appears corrupted or password-protected. Please upload a clean LinkedIn "Save to PDF" export or switch to Paste mode.',
        },
        { status: 422 }
      );
    }
  } else {
    let body: {
      headline?: string;
      about?: string;
      experience?: string;
      rawText?: string;
      targetRole?: string;
    };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
    }

    if (body.targetRole?.trim()) {
      targetRole = body.targetRole.trim().slice(0, 120);
    }

    const sections = [
      body.headline?.trim() ? `HEADLINE:\n${body.headline.trim()}` : '',
      body.about?.trim() ? `ABOUT:\n${body.about.trim()}` : '',
      body.experience?.trim() ? `EXPERIENCE / PROJECTS:\n${body.experience.trim()}` : '',
      body.rawText?.trim() || '',
    ].filter(Boolean);

    rawProfileText = sections.join('\n\n').trim();
    extractedChars = rawProfileText.length;

    if (rawProfileText.length < 25) {
      return NextResponse.json(
        {
          error:
            'Please paste at least your LinkedIn headline, About section, or experience text (25+ characters).',
        },
        { status: 400 }
      );
    }
  }

  // STRICT PLAN GATE: 1 lifetime free preview for Free & Starter, unlimited for Pro Apply (₹299) & Placement Complete (₹599).
  let consumedLogId: string | null = null;
  let previewUsed = false;
  if (!unlocked && auth.mode === 'supabase') {
    const quota = await consumeUsageAtomically({
      auth,
      action: 'linkedin_optimize',
      limit: 1,
      since: null,
    });
    if (!quota.allowed) {
      return NextResponse.json(
        {
          locked: true,
          requiredPlan: 'pro_apply',
          upgradeUrl: '/pricing?plan=pro_apply',
          error:
            'You used your 1 free LinkedIn Optimizer preview. Upgrade to Pro Apply (₹299 / 3 months) or Placement Complete (₹599) for unlimited optimizations.',
        },
        { status: 403 }
      );
    }
    consumedLogId = quota.logId;
    previewUsed = true;
  }

  try {
    const result = await optimizeLinkedInProfile({
      rawProfileText,
      targetRole,
      candidateProfile: savedProfile,
      extractedChars,
    });
    return NextResponse.json({ result, previewUsed, unlocked });
  } catch (err) {
    await refundUsageLog(consumedLogId);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'LinkedIn optimization failed. Please retry.',
      },
      { status: 502 }
    );
  }
}
