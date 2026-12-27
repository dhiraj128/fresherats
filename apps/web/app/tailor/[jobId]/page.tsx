import React from 'react';
import { notFound } from 'next/navigation';
import type { Job } from '@fresher-ats/shared';
import { TailorStudio } from '@/components/TailorStudio';
import { SAMPLE_JOBS } from '@/lib/sample-data';
import { createSupabaseServerClient, isSupabaseServerConfigured } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export default async function TailorJobPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = await params;
  let job: Job | null = null;

  if (isSupabaseServerConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data } = await supabase
        .from('jobs')
        .select('*')
        .eq('id', jobId)
        .maybeSingle();
      if (data) job = data as Job;
    }
  }

  if (!job) {
    job = SAMPLE_JOBS.find((j) => j.id === jobId) ?? null;
  }

  if (!job) {
    notFound();
  }

  return <TailorStudio job={job} isCustom={false} />;
}
