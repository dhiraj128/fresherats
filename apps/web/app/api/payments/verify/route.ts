import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { PLAN_CATALOG } from '@fresher-ats/shared';
import { createSupabaseAdminClient, resolveAuthContext } from '@/lib/supabase-server';

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const keySecret = (process.env.RAZORPAY_KEY_SECRET ?? '').trim();
  if (!keySecret || keySecret.includes('your-')) {
    return NextResponse.json(
      {
        setupPending: true,
        error: 'Checkout keys pending setup — RAZORPAY_KEY_SECRET is not configured yet.',
      },
      { status: 503 }
    );
  }

  let body: {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    plan?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const orderId = body.razorpay_order_id?.trim() ?? '';
  const paymentId = body.razorpay_payment_id?.trim() ?? '';
  const signature = body.razorpay_signature?.trim() ?? '';

  if (!orderId || !paymentId || !signature) {
    return NextResponse.json(
      { error: 'Missing payment verification parameters.' },
      { status: 400 }
    );
  }

  const expectedHex = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(signature, 'hex');
  const valid =
    expectedBuf.length > 0 &&
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!valid) {
    return NextResponse.json(
      { error: 'Invalid payment signature. Plan was not activated.' },
      { status: 400 }
    );
  }

  if (auth.mode === 'supabase') {
    const admin = createSupabaseAdminClient() ?? auth.supabase;
    if (!admin) {
      return NextResponse.json({ error: 'Database unavailable' }, { status: 500 });
    }

    // Look up trusted order record in public.payments
    const { data: paymentRow, error: payErr } = await admin
      .from('payments')
      .select('id, user_id, plan, status')
      .eq('razorpay_order_id', orderId)
      .maybeSingle();

    if (payErr) {
      return NextResponse.json({ error: payErr.message }, { status: 500 });
    }

    if (!paymentRow || paymentRow.user_id !== auth.userId) {
      return NextResponse.json(
        { error: 'Order not found for this account.' },
        { status: 400 }
      );
    }

    const trustedPlan = String(paymentRow.plan);
    if (body.plan && body.plan.trim() !== trustedPlan) {
      return NextResponse.json(
        { error: 'Plan mismatch for this payment order.' },
        { status: 400 }
      );
    }

    const planDef = PLAN_CATALOG.find((p) => p.id === trustedPlan && p.id !== 'free');
    if (!planDef) {
      return NextResponse.json({ error: 'Invalid plan on payment order.' }, { status: 400 });
    }

    // Fetch existing expiry for idempotent check or duration stacking
    const { data: profileRow } = await admin
      .from('profiles')
      .select('plan_expires_at')
      .eq('user_id', auth.userId)
      .maybeSingle();

    // Idempotent return if webhook or prior verify already marked order paid
    if (paymentRow.status === 'paid') {
      return NextResponse.json({
        verified: true,
        alreadyProcessed: true,
        plan: trustedPlan,
        planExpiresAt: profileRow?.plan_expires_at ?? null,
      });
    }

    const existingExpiryMs = profileRow?.plan_expires_at
      ? new Date(String(profileRow.plan_expires_at)).getTime()
      : 0;
    const baseMs = Math.max(Date.now(), Number.isFinite(existingExpiryMs) ? existingExpiryMs : 0);
    const durationDays = planDef.durationDays ?? 30;
    const expiresAt = new Date(baseMs + durationDays * 24 * 3600 * 1000).toISOString();
    const nowIso = new Date().toISOString();

    await admin
      .from('payments')
      .update({
        razorpay_payment_id: paymentId,
        razorpay_signature: signature,
        status: 'paid',
        updated_at: nowIso,
      })
      .eq('id', paymentRow.id)
      .eq('user_id', auth.userId);

    const { error: profileErr } = await admin
      .from('profiles')
      .update({
        plan: trustedPlan,
        plan_expires_at: expiresAt,
        updated_at: nowIso,
      })
      .eq('user_id', auth.userId);

    if (profileErr) {
      return NextResponse.json({ error: profileErr.message }, { status: 500 });
    }

    return NextResponse.json({
      verified: true,
      plan: trustedPlan,
      planExpiresAt: expiresAt,
    });
  }

  // Local fallback mode
  const fallbackDef = PLAN_CATALOG.find((p) => p.id === body.plan && p.id !== 'free');
  if (!fallbackDef) {
    return NextResponse.json({ error: 'Invalid plan.' }, { status: 400 });
  }
  const expiresAt = new Date(
    Date.now() + (fallbackDef.durationDays ?? 30) * 24 * 3600 * 1000
  ).toISOString();
  return NextResponse.json({
    verified: true,
    plan: fallbackDef.id,
    planExpiresAt: expiresAt,
  });
}
