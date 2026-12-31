import { NextResponse } from 'next/server';
import { upgradeProjectBullets } from '@/lib/career-llm';
import { hasProOrComplete, isActiveStarter } from '@/lib/plan-gates';
import { resolveAuthContext } from '@/lib/supabase-server';
import {
  consumeUsageAtomically,
  loadUserEntitlements,
  refundUsageLog,
} from '@/lib/trial';

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json(
      { error: 'Please sign in to upgrade project bullets.' },
      { status: 401 }
    );
  }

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

  if (!projectName || description.length < 15) {
    return NextResponse.json(
      {
        error:
          'Enter a project name and at least a short description (15+ characters).',
      },
      { status: 400 }
    );
  }

  const ent = await loadUserEntitlements(auth);
  const unlockedUnlimited = hasProOrComplete(ent.plan, ent.planExpiresAt);
  const starter = isActiveStarter(ent.plan, ent.planExpiresAt);
  const targetRole =
    (body.targetRole ?? '').trim().slice(0, 120) ||
    ent.profile.basics.targetRole ||
    '';

  // STRICT PLAN GATE: Free = 1 lifetime preview; Starter (₹99) = 5 uses per paid window; Pro Apply (₹299) & Complete (₹599) = unlimited.
  let consumedLogId: string | null = null;
  let usedCount: number | null = null;
  const limit = unlockedUnlimited ? null : starter ? 5 : 1;

  if (limit !== null && auth.mode === 'supabase') {
    const quota = await consumeUsageAtomically({
      auth,
      action: 'project_upgrade',
      limit,
      since: starter ? ent.planWindowStart : null,
    });
    if (!quota.allowed) {
      const requiredPlan = starter ? 'pro_apply' : 'starter';
      return NextResponse.json(
        {
          locked: true,
          requiredPlan,
          upgradeUrl: `/pricing?plan=${requiredPlan}`,
          usedCount: quota.usedCount,
          limit,
          error: starter
            ? 'You have used all 5 Project Bullet Upgrader runs in Starter Pack. Upgrade to Pro Apply (₹299) or Placement Complete (₹599) for unlimited upgrades.'
            : 'You used your 1 free Project Bullet Upgrader preview. Upgrade to Starter Pack (₹99, 5 uses) or Pro Apply (₹299, unlimited).',
        },
        { status: 403 }
      );
    }
    consumedLogId = quota.logId;
    usedCount = quota.usedCount;
  }

  try {
    const result = await upgradeProjectBullets({
      projectName,
      description,
      techStack,
      impact,
      targetRole,
    });
    return NextResponse.json({
      result,
      usedCount,
      limit,
      unlocked: unlockedUnlimited,
    });
  } catch (err) {
    await refundUsageLog(consumedLogId);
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
