import { NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/supabase-server';
import { extractTextFromPdfBuffer } from '@/lib/pdf-extract';
import { parseResumeTextToMasterProfile } from '@/lib/llm';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'Expected multipart/form-data with a PDF file field named "file".' },
      { status: 400 }
    );
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: 'Missing PDF file in "file" field.' },
      { status: 400 }
    );
  }

  if (file.size === 0 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: 'PDF must be non-empty and under 5 MB.' },
      { status: 400 }
    );
  }

  const isPdfMime =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfMime) {
    return NextResponse.json(
      { error: 'Only PDF files are supported.' },
      { status: 400 }
    );
  }

  try {
    const buffer = await file.arrayBuffer();
    const { text, totalPages } = await extractTextFromPdfBuffer(buffer);
    if (!text || text.length < 20) {
      return NextResponse.json(
        {
          error:
            'Could not extract selectable text from this PDF. Please upload a text-based PDF resume (not a scanned image).',
        },
        { status: 422 }
      );
    }

    const { profile, usedFallback } = await parseResumeTextToMasterProfile(text);
    return NextResponse.json({
      profile,
      totalPages,
      extractedChars: text.length,
      extractedText: text.slice(0, 12000),
      usedFallback,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'PDF parsing failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
