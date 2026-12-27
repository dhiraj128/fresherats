import { NextResponse } from 'next/server';
import type { ApplicationStatus } from '@fresher-ats/shared';
import { resolveAuthContext } from '@/lib/supabase-server';
import {
  listLocalApplications,
  updateLocalApplicationStatus,
} from '@/lib/local-store';

const VALID_STATUSES = new Set<ApplicationStatus>([
  'saved',
  'applied',
  'assessment',
  'interview',
  'rejected',
  'offer',
]);

export async function GET(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (auth.mode === 'local' || !auth.supabase) {
    return NextResponse.json({
      applications: listLocalApplications(),
      mode: 'local',
    });
  }

  const { data, error } = await auth.supabase
    .from('applications')
    .select('*')
    .eq('user_id', auth.userId)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    applications: data ?? [],
    mode: 'supabase',
  });
}

export async function PATCH(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { id?: string; status?: ApplicationStatus };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body.id || !body.status || !VALID_STATUSES.has(body.status)) {
    return NextResponse.json(
      { error: 'Valid application id and status are required.' },
      { status: 400 }
    );
  }

  if (auth.mode === 'local' || !auth.supabase) {
    const updated = updateLocalApplicationStatus(body.id, body.status);
    if (!updated) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404 });
    }
    return NextResponse.json({ application: updated, mode: 'local' });
  }

  const { data, error } = await auth.supabase
    .from('applications')
    .update({
      status: body.status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', body.id)
    .eq('user_id', auth.userId)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ application: data, mode: 'supabase' });
}
