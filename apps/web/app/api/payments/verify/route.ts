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
  const planDef = PLAN_CATALOG.find((p) => p.id === body.plan && p.id !== 'free');

  if (!orderId || !paymentId || !signature || !planDef) {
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
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!valid) {
    return NextResponse.json(
      { error: 'Invalid payment signature. Plan was not activated.' },
      { status: 400 }
    );
  }

  const durationDays = planDef.durationDays ?? 30;
  const expiresAt = new Date(Date.now() + durationDays * 24 * 3600 * 1000).toISOString();

  if (auth.mode === 'supabase') {
    const admin = createSupabaseAdminClient() ?? auth.supabase;
    if (!admin) {
      return NextResponse.json({ error: 'Database unavailable' }, { status: 500 });
    }

    await admin
      .from('payments')
      .update({
        razorpay_payment_id: paymentId,
        razorpay_signature: signature,
        status: 'paid',
        updated_at: new Date().toISOString(),
      })
      .eq('razorpay_order_id', orderId)
      .eq('user_id', auth.userId);

    const { error: profileErr } = await admin
      .from('profiles')
      .update({
        plan: planDef.id,
        plan_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', auth.userId);

    if (profileErr) {
      return NextResponse.json({ error: profileErr.message }, { status: 500 });
    }
  }

  return NextResponse.json({
    verified: true,
    plan: planDef.id,
    planExpiresAt: expiresAt,
  });
}
