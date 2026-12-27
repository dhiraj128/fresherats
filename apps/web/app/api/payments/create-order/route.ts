import { NextResponse } from 'next/server';
import { PLAN_CATALOG } from '@fresher-ats/shared';
import { createSupabaseAdminClient, resolveAuthContext } from '@/lib/supabase-server';

function isRazorpayConfigured(): boolean {
  const keyId = (process.env.RAZORPAY_KEY_ID ?? '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET ?? '').trim();
  return (
    Boolean(keyId) &&
    Boolean(keySecret) &&
    !keyId.includes('your-') &&
    !keySecret.includes('your-')
  );
}

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json({ error: 'Please sign in with Google first.' }, { status: 401 });
  }

  let body: { plan?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const planDef = PLAN_CATALOG.find(
    (p) => p.id === body.plan && p.id !== 'free'
  );
  if (!planDef) {
    return NextResponse.json(
      { error: 'Select a valid paid plan (apply_pass, placement_season, or placement_complete).' },
      { status: 400 }
    );
  }

  if (!isRazorpayConfigured()) {
    return NextResponse.json(
      {
        setupPending: true,
        error:
          'Checkout keys pending setup — add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in apps/web/.env.local to activate live Razorpay payments.',
        plan: planDef.id,
        amountPaise: planDef.amountPaise,
      },
      { status: 503 }
    );
  }

  const keyId = process.env.RAZORPAY_KEY_ID!.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET!.trim();
  const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const receipt = `fa_${planDef.id.slice(0, 8)}_${Date.now()}`.slice(0, 40);
  const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: planDef.amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        user_id: auth.userId,
        plan: planDef.id,
      },
    }),
  });

  if (!rzpRes.ok) {
    const errText = await rzpRes.text();
    return NextResponse.json(
      { error: `Razorpay order creation failed (${rzpRes.status}): ${errText.slice(0, 160)}` },
      { status: 502 }
    );
  }

  const order = (await rzpRes.json()) as {
    id: string;
    amount: number;
    currency: string;
  };

  if (auth.mode === 'supabase') {
    const admin = createSupabaseAdminClient() ?? auth.supabase;
    if (admin) {
      await admin.from('payments').insert({
        user_id: auth.userId,
        plan: planDef.id,
        amount_paise: planDef.amountPaise,
        currency: 'INR',
        razorpay_order_id: order.id,
        status: 'created',
      });
    }
  }

  return NextResponse.json({
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() || keyId,
    plan: planDef.id,
    planName: planDef.name,
  });
}
