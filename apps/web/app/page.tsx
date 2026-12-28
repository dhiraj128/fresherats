import React from 'react';
import type { JobListItem } from '@fresher-ats/shared';
import { JobBoardClient } from '@/components/JobBoardClient';
import { loadApprovedStudentReviews } from '@/lib/reviews';
import { SAMPLE_JOBS } from '@/lib/sample-data';
import { createSupabaseServerClient, isSupabaseServerConfigured } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

// Egress-safe projection: never select jd_text in the initial page payload
const LIST_COLUMNS =
  'id, ats_type, company_name, title, role_category, location, is_remote, apply_url, extracted_skills, is_true_fresher, trap_reason, posted_at, last_seen_at';

export default async function JobsPage() {
  let initialJobs: JobListItem[] = SAMPLE_JOBS.filter((j) => j.is_true_fresher).map(
    ({ jd_text: _omitted, external_id: _e, is_active: _a, created_at: _c, ...rest }) => rest
  );
  let totalMatching = initialJobs.length;
  let trapCount = SAMPLE_JOBS.filter((j) => !j.is_true_fresher).length;
  let dataSource: 'supabase' | 'local' = 'local';

  if (isSupabaseServerConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const [jobsRes, trapRes] = await Promise.all([
        supabase
          .from('jobs')
          .select(LIST_COLUMNS, { count: 'exact' })
          .eq('is_active', true)
          .eq('is_true_fresher', true)
          .order('posted_at', { ascending: false, nullsFirst: false })
          .order('id', { ascending: true })
          .range(0, 23),
        supabase
          .from('jobs')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true)
          .eq('is_true_fresher', false),
      ]);

      if (!jobsRes.error && jobsRes.data && jobsRes.data.length > 0) {
        initialJobs = jobsRes.data as JobListItem[];
        totalMatching = jobsRes.count ?? initialJobs.length;
        trapCount = trapRes.count ?? 0;
        dataSource = 'supabase';
      }
    }
  }

  const reviewData = await loadApprovedStudentReviews();

  return (
    <JobBoardClient
      initialJobs={initialJobs}
      initialTotalActive={totalMatching}
      initialTrapCount={trapCount}
      initialHasMore={initialJobs.length < totalMatching}
      dataSource={dataSource}
      initialReviews={reviewData.reviews}
      initialReviewCount={reviewData.count}
      initialAvgRating={reviewData.averageRating}
    />
  );
}
