import { ROLE_CATEGORIES } from '@fresher-ats/shared';
import type { SupabaseClient } from '@supabase/supabase-js';

export type SectorCountsMap = Record<string, number>;

export function emptySectorCounts(): SectorCountsMap {
  const map: SectorCountsMap = {};
  for (const cat of ROLE_CATEGORIES) {
    map[cat] = 0;
  }
  return map;
}

/**
 * Fetches exact active DB job counts grouped by the 8 FresherATS sectors.
 * Prefers the lightweight 8-row Postgres RPC `get_job_sector_counts` (~250 bytes egress),
 * and gracefully falls back to paginated `role_category`-only selects if RPC is absent.
 */
export async function fetchSectorCounts(
  supabase: SupabaseClient,
  hideTraps: boolean
): Promise<SectorCountsMap> {
  const counts = emptySectorCounts();

  try {
    const rpcRes = await supabase.rpc('get_job_sector_counts', {
      p_hide_traps: hideTraps,
    });
    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      for (const row of rpcRes.data as Array<{ role_category: string; job_count: number | string }>) {
        if (row.role_category) {
          counts[row.role_category] = Number(row.job_count) || 0;
        }
      }
      return counts;
    }
  } catch {
    // Fall through to paginated role_category projection
  }

  const pageSize = 1000;
  for (let page = 0; page < 5; page += 1) {
    const from = page * pageSize;
    let query = supabase
      .from('jobs')
      .select('role_category')
      .eq('is_active', true);
    if (hideTraps) {
      query = query.eq('is_true_fresher', true);
    }
    const res = await query.range(from, from + pageSize - 1);
    if (res.error || !res.data) break;
    for (const row of res.data as Array<{ role_category: string | null }>) {
      const key = row.role_category || 'Core Engineering & Internships';
      counts[key] = (counts[key] ?? 0) + 1;
    }
    if (res.data.length < pageSize) break;
  }

  return counts;
}
