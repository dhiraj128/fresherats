import { NextResponse } from 'next/server';
import { ROLE_CATEGORIES, type JobListItem } from '@fresher-ats/shared';
import { fetchSectorCounts, emptySectorCounts } from '@/lib/job-counts';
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
  const sort = (searchParams.get('sort') ?? 'newest').trim().toLowerCase();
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

      if (sort === 'company_asc') {
        queryBuilder = queryBuilder
          .order('company_name', { ascending: true })
          .order('posted_at', { ascending: false, nullsFirst: false })
          .order('id', { ascending: true });
      } else {
        queryBuilder = queryBuilder
          .order('posted_at', { ascending: false, nullsFirst: false })
          .order('id', { ascending: true });
      }

      const [listRes, trapRes, categoryCounts] = await Promise.all([
        queryBuilder.range(offset, offset + limit - 1),
        supabase
          .from('jobs')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true)
          .eq('is_true_fresher', false),
        fetchSectorCounts(supabase, hideTraps),
      ]);

      if (!listRes.error && listRes.data) {
        const total = listRes.count ?? listRes.data.length;
        const totalActiveAll = Object.values(categoryCounts).reduce((sum, n) => sum + n, 0);
        return NextResponse.json(
          {
            jobs: listRes.data as JobListItem[],
            total,
            totalActiveAll,
            trapCount: trapRes.count ?? 0,
            categoryCounts,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(total / limit)),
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
  const categoryCounts = emptySectorCounts();
  for (const j of SAMPLE_JOBS) {
    if (hideTraps && !j.is_true_fresher) continue;
    if (ROLE_CATEGORIES.includes(j.role_category as (typeof ROLE_CATEGORIES)[number])) {
      categoryCounts[j.role_category] = (categoryCounts[j.role_category] ?? 0) + 1;
    }
  }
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

  if (sort === 'company_asc') {
    filtered.sort((a, b) => a.company_name.localeCompare(b.company_name));
  } else {
    filtered.sort((a, b) =>
      String(b.posted_at ?? '').localeCompare(String(a.posted_at ?? ''))
    );
  }

  const pageSlice: JobListItem[] = filtered.slice(offset, offset + limit).map(
    ({ jd_text: _omitted, external_id: _e, is_active: _a, created_at: _c, ...rest }) => rest
  );
  const totalActiveAll = Object.values(categoryCounts).reduce((sum, n) => sum + n, 0);

  return NextResponse.json(
    {
      jobs: pageSlice,
      total: filtered.length,
      totalActiveAll,
      trapCount,
      categoryCounts,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
      hasMore: offset + pageSlice.length < filtered.length,
      source: 'local',
    },
    { headers: CACHE_HEADERS }
  );
}
