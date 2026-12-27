import { NextResponse } from 'next/server';
import type { Job } from '@fresher-ats/shared';
import { SAMPLE_JOBS } from '@/lib/sample-data';
import { createSupabaseServerClient, isSupabaseServerConfigured } from '@/lib/supabase-server';

const DETAIL_CACHE = {
  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await context.params;
  if (!jobId) {
    return NextResponse.json({ error: 'Missing jobId' }, { status: 400 });
  }

  if (isSupabaseServerConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('jobs')
        .select('*')
        .eq('id', jobId)
        .maybeSingle();
      if (!error && data) {
        return NextResponse.json(
          { job: data as Job, source: 'supabase' },
          { headers: DETAIL_CACHE }
        );
      }
    }
  }

  const fallback = SAMPLE_JOBS.find((j) => j.id === jobId);
  if (fallback) {
    return NextResponse.json(
      { job: fallback, source: 'local' },
      { headers: DETAIL_CACHE }
    );
  }

  return NextResponse.json({ error: 'Job not found' }, { status: 404 });
}
