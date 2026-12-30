import type { MetadataRoute } from 'next';
import { fetchAllSeoCategoryCounts } from '@/lib/jobs-seo';
import { JOB_CATEGORY_PAGES, SITE_URL } from '@/lib/seo';
import { createSupabasePublicClient, isSupabaseServerConfigured } from '@/lib/supabase-server';

// Cached ISR sitemap (30 min) so Googlebot receives fast, stable XML without per-hit DB timeouts
export const revalidate = 1800;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'hourly', priority: 1.0 },
    { url: `${SITE_URL}/jobs`, lastModified: now, changeFrequency: 'hourly', priority: 0.95 },
    { url: `${SITE_URL}/pricing`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/extension`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/prep`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE_URL}/tailor/custom`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE_URL}/terms`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE_URL}/privacy`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE_URL}/refund-policy`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE_URL}/contact`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/status`, lastModified: now, changeFrequency: 'daily', priority: 0.5 },
  ];

  // Include only category pages with live active roles (no thin/empty URLs in sitemap)
  const categoryCounts = await fetchAllSeoCategoryCounts();
  const categoryEntries: MetadataRoute.Sitemap = JOB_CATEGORY_PAGES.filter(
    (cat) => (categoryCounts[cat.slug] ?? 0) > 0
  ).map((cat) => ({
    url: `${SITE_URL}/jobs/${cat.slug}`,
    lastModified: now,
    changeFrequency: 'daily',
    priority: 0.9,
  }));

  // Include strictly active, verified fresher individual job detail pages
  const jobEntries: MetadataRoute.Sitemap = [];
  if (isSupabaseServerConfigured()) {
    const supabase = createSupabasePublicClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('jobs')
        .select('id, posted_at, last_seen_at')
        .eq('is_active', true)
        .eq('is_true_fresher', true)
        .order('posted_at', { ascending: false, nullsFirst: false })
        .range(0, 999);

      if (!error && data && data.length > 0) {
        for (const row of data as Array<{
          id: string;
          posted_at: string | null;
          last_seen_at: string | null;
        }>) {
          const ref = row.last_seen_at || row.posted_at;
          const lastMod = ref ? new Date(ref) : now;
          jobEntries.push({
            url: `${SITE_URL}/jobs/role/${encodeURIComponent(row.id)}`,
            lastModified: Number.isFinite(lastMod.getTime()) ? lastMod : now,
            changeFrequency: 'daily',
            priority: 0.7,
          });
        }
      }
    }
  }

  return [...staticEntries, ...categoryEntries, ...jobEntries];
}
