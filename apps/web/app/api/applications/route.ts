import type { ApplicationStatus } from '@fresher-ats/shared';
import { corsJson, corsPreflight } from '@/lib/cors';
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

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}

export async function GET(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  if (auth.mode === 'local' || !auth.supabase) {
    return corsJson(request, {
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
    return corsJson(request, { error: error.message }, { status: 500 });
  }

  return corsJson(request, {
    applications: data ?? [],
    mode: 'supabase',
  });
}

export async function PATCH(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return corsJson(request, { error: 'Unauthorized' }, { status: 401 });
  }

  let body: { id?: string; status?: ApplicationStatus };
  try {
    body = await request.json();
  } catch {
    return corsJson(request, { error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body.id || !body.status || !VALID_STATUSES.has(body.status)) {
    return corsJson(
      request,
      { error: 'Valid application id and status are required.' },
      { status: 400 }
    );
  }

  if (auth.mode === 'local' || !auth.supabase) {
    const updated = updateLocalApplicationStatus(body.id, body.status);
    if (!updated) {
      return corsJson(request, { error: 'Application not found' }, { status: 404 });
    }
    return corsJson(request, { application: updated, mode: 'local' });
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
    return corsJson(request, { error: error.message }, { status: 500 });
  }

  return corsJson(request, { application: data, mode: 'supabase' });
}
