import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  createSupabaseAdminClient,
  isSupabaseServerConfigured,
  resolveAuthContext,
} from '@/lib/supabase-server';
import {
  addLocalSupportTicket,
  getLocalProfile,
  listLocalSupportTickets,
  updateLocalSupportTicketStatus,
} from '@/lib/local-store';
import {
  SUPPORT_EMAIL,
  isAdminEmail,
  type SupportCategory,
  type SupportTicket,
  type SupportTicketStatus,
} from '@/lib/support-config';

const ALLOWED_CATEGORIES = new Set<SupportCategory>([
  'bug',
  'payment',
  'feedback',
  'broken_job',
]);
const ALLOWED_STATUSES = new Set<SupportTicketStatus>(['open', 'resolved']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateTicketCode(): string {
  const bytes = crypto.randomBytes(5);
  let suffix = '';
  for (let i = 0; i < 5; i += 1) {
    suffix += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return `FA-${suffix}`;
}

export async function POST(request: Request) {
  let body: {
    email?: string;
    category?: string;
    subject?: string;
    message?: string;
    paymentId?: string;
    pageUrl?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const email = (body.email ?? '').trim().toLowerCase();
  const category = (body.category ?? '').trim() as SupportCategory;
  const subject = (body.subject ?? '').trim();
  const message = (body.message ?? '').trim();
  const paymentId = (body.paymentId ?? '').trim().slice(0, 100) || null;
  const pageUrl = (body.pageUrl ?? '').trim().slice(0, 500) || null;

  if (!email || !EMAIL_RE.test(email)) {
    return NextResponse.json(
      { error: 'Please enter a valid email address.' },
      { status: 400 }
    );
  }
  if (!ALLOWED_CATEGORIES.has(category)) {
    return NextResponse.json(
      { error: 'Invalid category. Choose bug, payment, feedback, or broken_job.' },
      { status: 400 }
    );
  }
  if (!subject || subject.length > 180) {
    return NextResponse.json(
      { error: 'Subject is required (max 180 characters).' },
      { status: 400 }
    );
  }
  if (!message || message.length > 2000) {
    return NextResponse.json(
      { error: 'Message is required (max 2000 characters).' },
      { status: 400 }
    );
  }

  // Optional auth — allow signed-out visitors to submit tickets cleanly
  let userId: string | null = null;
  let userPlan = 'free';
  const auth = await resolveAuthContext(request).catch(() => null);

  if (!isSupabaseServerConfigured()) {
    const localProf = getLocalProfile();
    userId = localProf.user_id;
    userPlan = localProf.plan || 'free';
    const ticket = addLocalSupportTicket({
      ticketCode: generateTicketCode(),
      userId,
      email,
      userPlan,
      category,
      subject,
      message,
      paymentId,
      pageUrl,
    });
    return NextResponse.json(
      {
        ticketCode: ticket.ticket_code,
        status: 'open',
        supportEmail: SUPPORT_EMAIL,
      },
      { status: 201 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: 'Support service unavailable. Please email us directly.' },
      { status: 500 }
    );
  }

  if (auth && auth.mode === 'supabase') {
    userId = auth.userId;
    const { data: prof } = await admin
      .from('profiles')
      .select('plan')
      .eq('user_id', auth.userId)
      .maybeSingle();
    if (prof?.plan) userPlan = String(prof.plan);
  }

  let createdCode = '';
  let lastErr: string | null = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const candidate = generateTicketCode();
    const { data, error } = await admin
      .from('support_tickets')
      .insert({
        ticket_code: candidate,
        user_id: userId,
        email,
        user_plan: userPlan,
        category,
        subject,
        message,
        payment_id: paymentId,
        page_url: pageUrl,
        status: 'open',
      })
      .select('ticket_code')
      .single();

    if (!error && data?.ticket_code) {
      createdCode = String(data.ticket_code);
      break;
    }
    lastErr = error?.message ?? 'Unknown insert error';
    if (!lastErr.toLowerCase().includes('duplicate')) break;
  }

  if (!createdCode) {
    return NextResponse.json(
      { error: lastErr || 'Could not save support ticket.' },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ticketCode: createdCode,
      status: 'open',
      supportEmail: SUPPORT_EMAIL,
    },
    { status: 201 }
  );
}

export async function GET(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Strictly lock GET /api/support to configured founder/admin emails
  if (auth.mode === 'supabase' && !isAdminEmail(auth.email)) {
    return NextResponse.json({ error: 'Access restricted.' }, { status: 403 });
  }

  if (auth.mode === 'local' || !isSupabaseServerConfigured()) {
    const tickets = listLocalSupportTickets();
    const open = tickets.filter((t) => t.status === 'open').length;
    const resolved = tickets.filter((t) => t.status === 'resolved').length;
    return NextResponse.json({
      tickets,
      counts: { open, resolved, total: tickets.length },
      supportEmail: SUPPORT_EMAIL,
    });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: 'Database unavailable.' }, { status: 500 });
  }

  const { data, error } = await admin
    .from('support_tickets')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const tickets = (data ?? []) as SupportTicket[];
  const open = tickets.filter((t) => t.status === 'open').length;
  const resolved = tickets.filter((t) => t.status === 'resolved').length;

  return NextResponse.json({
    tickets,
    counts: { open, resolved, total: tickets.length },
    supportEmail: SUPPORT_EMAIL,
  });
}

export async function PATCH(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (auth.mode === 'supabase' && !isAdminEmail(auth.email)) {
    return NextResponse.json({ error: 'Access restricted.' }, { status: 403 });
  }

  let body: { id?: string; status?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const id = (body.id ?? '').trim();
  const status = (body.status ?? '').trim() as SupportTicketStatus;
  if (!id || !ALLOWED_STATUSES.has(status)) {
    return NextResponse.json(
      { error: 'Valid ticket id and status (open | resolved) are required.' },
      { status: 400 }
    );
  }

  if (auth.mode === 'local' || !isSupabaseServerConfigured()) {
    const updated = updateLocalSupportTicketStatus(id, status);
    if (!updated) {
      return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 });
    }
    return NextResponse.json({ ticket: updated });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: 'Database unavailable.' }, { status: 500 });
  }

  const { data, error } = await admin
    .from('support_tickets')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ticket: data as SupportTicket });
}
