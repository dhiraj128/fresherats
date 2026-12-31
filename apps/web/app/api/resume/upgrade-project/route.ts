import { NextResponse } from 'next/server';
import { upgradeProjectBullets } from '@/lib/career-llm';
import { resolveAuthContext } from '@/lib/supabase-server';
import { loadUserEntitlements } from '@/lib/trial';

export async function POST(request: Request) {
  let body: {
    projectName?: string;
    description?: string;
    techStack?: string;
    impact?: string;
    targetRole?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const projectName = (body.projectName ?? '').trim().slice(0, 140);
  const description = (body.description ?? '').trim().slice(0, 2500);
  const techStack = (body.techStack ?? '').trim().slice(0, 500);
  const impact = (body.impact ?? '').trim().slice(0, 500);
  let targetRole = (body.targetRole ?? '').trim().slice(0, 120);

  if (!projectName || description.length < 15) {
    return NextResponse.json(
      {
        error:
          'Enter a project name and at least a short description (15+ characters).',
      },
      { status: 400 }
    );
  }

  if (!targetRole) {
    const auth = await resolveAuthContext(request);
    if (auth) {
      const ent = await loadUserEntitlements(auth);
      targetRole = ent.profile.basics.targetRole ?? '';
    }
  }

  try {
    const result = await upgradeProjectBullets({
      projectName,
      description,
      techStack,
      impact,
      targetRole,
    });
    return NextResponse.json({ result });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Could not upgrade project bullets.',
      },
      { status: 502 }
    );
  }
}
