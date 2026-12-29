import type { Job, JobListItem } from '@fresher-ats/shared';
import { fetchSectorCounts } from '@/lib/job-counts';
import { SAMPLE_JOBS } from '@/lib/sample-data';
import { JOB_CATEGORY_PAGES, type JobCategoryPageDef } from '@/lib/seo';
import { createSupabasePublicClient, isSupabaseServerConfigured } from '@/lib/supabase-server';

const LIST_COLUMNS =
  'id, ats_type, company_name, title, role_category, location, is_remote, apply_url, extracted_skills, is_true_fresher, trap_reason, posted_at, last_seen_at';

function toListItem(job: Job): JobListItem {
  const { jd_text: _jd, external_id: _ext, is_active: _act, created_at: _cr, ...rest } = job;
  return rest;
}

function matchesCategorySample(job: Job, def: JobCategoryPageDef): boolean {
  if (!job.is_active || !job.is_true_fresher) return false;
  if (def.filterType === 'category') return job.role_category === def.filterValue;
  if (def.filterType === 'intern') return job.title.toLowerCase().includes('intern');
  return job.is_remote || (job.location || '').toLowerCase().includes('remote');
}

export async function fetchAllSeoCategoryCounts(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const c of JOB_CATEGORY_PAGES) {
    counts[c.slug] = 0;
  }

  if (isSupabaseServerConfigured()) {
    const supabase = createSupabasePublicClient();
    if (supabase) {
      const [sectorCounts, internRes, remoteRes] = await Promise.all([
        fetchSectorCounts(supabase, true),
        supabase
          .from('jobs')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true)
          .eq('is_true_fresher', true)
          .ilike('title', '%intern%'),
        supabase
          .from('jobs')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true)
          .eq('is_true_fresher', true)
          .or('is_remote.eq.true,location.ilike.%remote%'),
      ]);

      for (const def of JOB_CATEGORY_PAGES) {
        if (def.filterType === 'category') {
          counts[def.slug] = sectorCounts[def.filterValue] ?? 0;
        } else if (def.filterType === 'intern') {
          counts[def.slug] = internRes.count ?? 0;
        } else {
          counts[def.slug] = remoteRes.count ?? 0;
        }
      }
      return counts;
    }
  }

  for (const def of JOB_CATEGORY_PAGES) {
    counts[def.slug] = SAMPLE_JOBS.filter((j) => matchesCategorySample(j, def)).length;
  }
  return counts;
}

export async function fetchCategoryJobs(
  def: JobCategoryPageDef,
  limit = 60
): Promise<{ jobs: JobListItem[]; total: number; source: 'supabase' | 'local' }> {
  if (isSupabaseServerConfigured()) {
    const supabase = createSupabasePublicClient();
    if (supabase) {
      let query = supabase
        .from('jobs')
        .select(LIST_COLUMNS, { count: 'exact' })
        .eq('is_active', true)
        .eq('is_true_fresher', true);

      if (def.filterType === 'category') {
        query = query.eq('role_category', def.filterValue);
      } else if (def.filterType === 'intern') {
        query = query.ilike('title', '%intern%');
      } else {
        query = query.or('is_remote.eq.true,location.ilike.%remote%');
      }

      const { data, count, error } = await query
        .order('posted_at', { ascending: false, nullsFirst: false })
        .order('id', { ascending: true })
        .range(0, limit - 1);

      if (!error && data) {
        return {
          jobs: data as JobListItem[],
          total: count ?? data.length,
          source: 'supabase',
        };
      }
    }
  }

  const matched = SAMPLE_JOBS.filter((j) => matchesCategorySample(j, def)).map(toListItem);
  return {
    jobs: matched.slice(0, limit),
    total: matched.length,
    source: 'local',
  };
}

export async function fetchActiveJobDetail(jobId: string): Promise<Job | null> {
  if (!jobId) return null;

  if (isSupabaseServerConfigured()) {
    const supabase = createSupabasePublicClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('jobs')
        .select('*')
        .eq('id', jobId)
        .eq('is_active', true)
        .maybeSingle();
      if (!error && data) {
        return data as Job;
      }
      return null;
    }
  }

  return SAMPLE_JOBS.find((j) => j.id === jobId && j.is_active) ?? null;
}
