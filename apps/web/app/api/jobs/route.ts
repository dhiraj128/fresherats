import { NextResponse } from 'next/server';
import type { JobListItem } from '@fresher-ats/shared';
import { SAMPLE_JOBS } from '@/lib/sample-data';
import { createSupabaseServerClient, isSupabaseServerConfigured } from '@/lib/supabase-server';

// Strict egress-safe column projection: NEVER select jd_text in list queries!
const LIST_COLUMNS =
  'id, ats_type, company_name, title, role_category, location, is_remote, apply_url, extracted_skills, is_true_fresher, trap_reason, posted_at, last_seen_at';

const CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
};

function sanitizeLikeTerm(raw: string): string {
  return raw.replace(/[%_,()]/g, ' ').trim();
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = sanitizeLikeTerm((searchParams.get('q') ?? '').trim());
  const category = (searchParams.get('category') ?? '').trim();
  const experience = (searchParams.get('experience') ?? 'all').trim().toLowerCase();
  const location = (searchParams.get('location') ?? '').trim().toLowerCase();
  const ats = (searchParams.get('ats') ?? 'all').trim().toLowerCase();
  const freshness = (searchParams.get('freshness') ?? 'all').trim().toLowerCase();
  const hideTrapsParam = searchParams.get('hideTraps');
  const hideTraps = hideTrapsParam === null ? true : hideTrapsParam !== 'false';
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(searchParams.get('limit') ?? '24', 10) || 24));
  const offset = (page - 1) * limit;

  const freshnessCutoffIso = (() => {
    const now = Date.now();
    if (freshness === '24h') return new Date(now - 24 * 3600 * 1000).toISOString();
    if (freshness === '3d') return new Date(now - 3 * 24 * 3600 * 1000).toISOString();
    if (freshness === '7d') return new Date(now - 7 * 24 * 3600 * 1000).toISOString();
    return null;
  })();

  if (isSupabaseServerConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      let queryBuilder = supabase
        .from('jobs')
        .select(LIST_COLUMNS, { count: 'exact' })
        .eq('is_active', true);

      if (hideTraps) {
        queryBuilder = queryBuilder.eq('is_true_fresher', true);
      }
      if (category && category !== 'All') {
        queryBuilder = queryBuilder.eq('role_category', category);
      }
      if (ats && ats !== 'all') {
        queryBuilder = queryBuilder.eq('ats_type', ats);
      }
      if (freshnessCutoffIso) {
        queryBuilder = queryBuilder.gte('posted_at', freshnessCutoffIso);
      }
      if (location && location !== 'all') {
        if (location === 'remote') {
          queryBuilder = queryBuilder.or('is_remote.eq.true,location.ilike.%remote%');
        } else {
          queryBuilder = queryBuilder.ilike('location', `%${sanitizeLikeTerm(location)}%`);
        }
      }
      if (experience && experience !== 'all') {
        if (experience === 'intern') {
          queryBuilder = queryBuilder.ilike('title', '%intern%');
        } else if (experience === 'fresher') {
          queryBuilder = queryBuilder.or(
            'title.ilike.%grad%,title.ilike.%fresher%,title.ilike.%trainee%,title.ilike.%entry%'
          );
        } else if (experience === 'sde1') {
          queryBuilder = queryBuilder.or(
            'title.ilike.%sde 1%,title.ilike.%sde-1%,title.ilike.%sde i%,title.ilike.%junior%,title.ilike.%associate%'
          );
        }
      }
      if (q) {
        queryBuilder = queryBuilder.or(
          `title.ilike.%${q}%,company_name.ilike.%${q}%,role_category.ilike.%${q}%`
        );
      }

      const [listRes, trapRes] = await Promise.all([
        queryBuilder
          .order('posted_at', { ascending: false, nullsFirst: false })
          .order('id', { ascending: true })
          .range(offset, offset + limit - 1),
        supabase
          .from('jobs')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true)
          .eq('is_true_fresher', false),
      ]);

      if (!listRes.error && listRes.data) {
        const total = listRes.count ?? listRes.data.length;
        return NextResponse.json(
          {
            jobs: listRes.data as JobListItem[],
            total,
            trapCount: trapRes.count ?? 0,
            page,
            limit,
            hasMore: offset + listRes.data.length < total,
            source: 'supabase',
          },
          { headers: CACHE_HEADERS }
        );
      }
    }
  }

  // Fallback local dataset (used only if Supabase is unconfigured or unreachable)
  const trapCount = SAMPLE_JOBS.filter((j) => !j.is_true_fresher).length;
  const qLower = q.toLowerCase();
  const cutoffMs = freshnessCutoffIso ? new Date(freshnessCutoffIso).getTime() : null;

  const filtered = SAMPLE_JOBS.filter((job) => {
    if (hideTraps && !job.is_true_fresher) return false;
    if (category && category !== 'All' && job.role_category !== category) return false;
    if (ats && ats !== 'all' && job.ats_type !== ats) return false;
    if (cutoffMs && job.posted_at && new Date(job.posted_at).getTime() < cutoffMs) {
      return false;
    }
    if (location && location !== 'all') {
      if (location === 'remote') {
        if (!job.is_remote && !job.location.toLowerCase().includes('remote')) return false;
      } else if (!job.location.toLowerCase().includes(location)) {
        return false;
      }
    }
    if (experience && experience !== 'all') {
      const titleLower = job.title.toLowerCase();
      if (experience === 'intern' && !titleLower.includes('intern')) return false;
      if (
        experience === 'fresher' &&
        !(titleLower.includes('grad') || titleLower.includes('fresher') || titleLower.includes('trainee'))
      ) {
        return false;
      }
      if (
        experience === 'sde1' &&
        !(
          titleLower.includes('sde 1') ||
          titleLower.includes('sde-1') ||
          titleLower.includes('junior') ||
          titleLower.includes('associate')
        )
      ) {
        return false;
      }
    }
    if (qLower) {
      const haystack = [
        job.title,
        job.company_name,
        job.role_category,
        job.location,
        ...(job.extracted_skills || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(qLower)) return false;
    }
    return true;
  });

  const pageSlice: JobListItem[] = filtered.slice(offset, offset + limit).map(
    ({ jd_text: _omitted, external_id: _e, is_active: _a, created_at: _c, ...rest }) => rest
  );

  return NextResponse.json(
    {
      jobs: pageSlice,
      total: filtered.length,
      trapCount,
      page,
      limit,
      hasMore: offset + pageSlice.length < filtered.length,
      source: 'local',
    },
    { headers: CACHE_HEADERS }
  );
}
