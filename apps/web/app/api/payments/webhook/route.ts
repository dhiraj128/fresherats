import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { PLAN_CATALOG } from '@fresher-ats/shared';
import { createSupabaseAdminClient } from '@/lib/supabase-server';

export const runtime = 'nodejs';

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
      };
    };
  };
}

export async function POST(request: Request) {
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET ?? '').trim();
  if (!webhookSecret || webhookSecret.includes('your-')) {
    return NextResponse.json(
      { error: 'Webhook secret not configured on server.' },
      { status: 500 }
    );
  }

  const signature = (request.headers.get('x-razorpay-signature') ?? '').trim();
  if (!signature) {
    return NextResponse.json(
      { error: 'Missing x-razorpay-signature header.' },
      { status: 401 }
    );
  }

  const rawBody = await request.text();
  const expectedHex = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(signature, 'hex');
  const valid =
    expectedBuf.length > 0 &&
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!valid) {
    return NextResponse.json(
      { error: 'Invalid webhook signature.' },
      { status: 401 }
    );
  }

  let payload: RazorpayWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const eventName = payload.event ?? '';
  if (eventName !== 'payment.captured' && eventName !== 'order.paid') {
    return NextResponse.json({ ok: true, ignored: true, event: eventName });
  }

  const orderId = (
    payload.payload?.payment?.entity?.order_id ||
    payload.payload?.order?.entity?.id ||
    ''
  ).trim();
  const paymentId = (payload.payload?.payment?.entity?.id || '').trim();

  if (!orderId) {
    return NextResponse.json({ ok: true, ignored: true, reason: 'missing_order_id' });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: 'Database unavailable.' }, { status: 500 });
  }

  const { data: paymentRow, error: findErr } = await admin
    .from('payments')
    .select('id, user_id, plan, status')
    .eq('razorpay_order_id', orderId)
    .maybeSingle();

  if (findErr) {
    return NextResponse.json({ error: findErr.message }, { status: 500 });
  }

  // CRITICAL: Shared Razorpay account — ignore orders belonging to other apps cleanly
  if (!paymentRow) {
    return NextResponse.json({ ok: true, ignored: true, reason: 'order_not_found' });
  }

  if (paymentRow.status === 'paid') {
    return NextResponse.json({ ok: true, idempotent: true, plan: paymentRow.plan });
  }

  const trustedPlan = String(paymentRow.plan);
  const planDef = PLAN_CATALOG.find((p) => p.id === trustedPlan && p.id !== 'free');
  if (!planDef) {
    return NextResponse.json({ ok: true, ignored: true, reason: 'unknown_plan' });
  }

  // Duration stacking: extend from existing expiry if still active
  const { data: profileRow } = await admin
    .from('profiles')
    .select('plan_expires_at')
    .eq('user_id', paymentRow.user_id)
    .maybeSingle();

  const existingExpiryMs = profileRow?.plan_expires_at
    ? new Date(String(profileRow.plan_expires_at)).getTime()
    : 0;
  const baseMs = Math.max(Date.now(), Number.isFinite(existingExpiryMs) ? existingExpiryMs : 0);
  const durationDays = planDef.durationDays ?? 30;
  const newExpiresAt = new Date(baseMs + durationDays * 24 * 3600 * 1000).toISOString();
  const nowIso = new Date().toISOString();

  await admin
    .from('payments')
    .update({
      razorpay_payment_id: paymentId || null,
      razorpay_signature: signature,
      status: 'paid',
      updated_at: nowIso,
    })
    .eq('id', paymentRow.id)
    .neq('status', 'paid');

  const { error: profErr } = await admin
    .from('profiles')
    .update({
      plan: trustedPlan,
      plan_expires_at: newExpiresAt,
      updated_at: nowIso,
    })
    .eq('user_id', paymentRow.user_id);

  if (profErr) {
    return NextResponse.json({ error: profErr.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    activated: true,
    plan: trustedPlan,
    planExpiresAt: newExpiresAt,
  });
}
