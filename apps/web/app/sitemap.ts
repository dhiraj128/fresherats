import type { MetadataRoute } from 'next';
import { createSupabaseServerClient, isSupabaseServerConfigured } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

// Canonical live host that serves HTTP 200 directly (apex 308-redirects here)
const SITE_URL = 'https://www.fresherats.in';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  // Only real, public HTTP-200 App Router pages (no /admin, /auth, /api, or unbuilt routes)
  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'hourly', priority: 1.0 },
    { url: `${SITE_URL}/pricing`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${SITE_URL}/extension`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${SITE_URL}/tailor/custom`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${SITE_URL}/prep`, lastModified: now, changeFrequency: 'weekly', priority: 0.75 },
    { url: `${SITE_URL}/profile`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/applications`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/status`, lastModified: now, changeFrequency: 'daily', priority: 0.5 },
  ];

  const jobEntries: MetadataRoute.Sitemap = [];
  if (isSupabaseServerConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const pageSize = 1000;
      for (let page = 0; page < 5; page += 1) {
        const from = page * pageSize;
        const { data, error } = await supabase
          .from('jobs')
          .select('id, posted_at, last_seen_at')
          .eq('is_active', true)
          .eq('is_true_fresher', true)
          .order('posted_at', { ascending: false, nullsFirst: false })
          .range(from, from + pageSize - 1);

        if (error || !data || data.length === 0) break;

        for (const row of data as Array<{
          id: string;
          posted_at: string | null;
          last_seen_at: string | null;
        }>) {
          const ref = row.last_seen_at || row.posted_at;
          const lastMod = ref ? new Date(ref) : now;
          jobEntries.push({
            url: `${SITE_URL}/tailor/${encodeURIComponent(row.id)}`,
            lastModified: Number.isFinite(lastMod.getTime()) ? lastMod : now,
            changeFrequency: 'daily',
            priority: 0.7,
          });
        }

        if (data.length < pageSize) break;
      }
    }
  }

  return [...staticEntries, ...jobEntries];
}
