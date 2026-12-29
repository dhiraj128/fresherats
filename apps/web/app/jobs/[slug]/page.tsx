import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, CheckCircle2, Clock, ExternalLink, MapPin, Sparkles } from 'lucide-react';
import { ATS_DISPLAY_META } from '@fresher-ats/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { fetchAllSeoCategoryCounts, fetchCategoryJobs } from '@/lib/jobs-seo';
import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  JOB_CATEGORY_MAP,
  JOB_CATEGORY_PAGES,
} from '@/lib/seo';
import { formatRelativeTime, getCompanyInitials } from '@/lib/utils';

export const revalidate = 1800;

export function generateStaticParams() {
  return JOB_CATEGORY_PAGES.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const def = JOB_CATEGORY_MAP[slug];
  if (!def) return {};
  const url = absoluteUrl(`/jobs/${def.slug}`);
  return {
    title: def.title,
    description: def.description,
    alternates: { canonical: url },
    openGraph: {
      title: `${def.title} | FresherATS`,
      description: def.description,
      url,
      type: 'website',
      siteName: 'FresherATS',
      images: ['/opengraph-image.png'],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${def.title} | FresherATS`,
      description: def.description,
      images: ['/twitter-image.png'],
    },
  };
}

export default async function JobCategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const def = JOB_CATEGORY_MAP[slug];
  if (!def) {
    notFound();
  }

  const [{ jobs, total }, allCounts] = await Promise.all([
    fetchCategoryJobs(def, 60),
    fetchAllSeoCategoryCounts(),
  ]);

  const related = def.relatedSlugs
    .map((s) => JOB_CATEGORY_MAP[s])
    .filter(Boolean);

  const otherActiveCategories = JOB_CATEGORY_PAGES.filter(
    (c) => c.slug !== def.slug && (allCounts[c.slug] ?? 0) > 0
  );

  const breadcrumbJsonLd = JSON.stringify(
    buildBreadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Jobs', path: '/jobs' },
      { name: def.label, path: `/jobs/${def.slug}` },
    ])
  ).replace(/</g, '\\u003c');

  return (
    <main className="relative z-10 mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }}
      />

      <nav aria-label="Breadcrumb" className="mb-5 text-xs text-[#94A3B8]">
        <Link href="/" className="hover:text-[#F8FAFC]">
          Home
        </Link>
        <span className="mx-2 text-[#64748B]">/</span>
        <Link href="/jobs" className="hover:text-[#F8FAFC]">
          Jobs
        </Link>
        <span className="mx-2 text-[#64748B]">/</span>
        <span className="text-[#E2E8F0]">{def.label}</span>
      </nav>

      <header className="glass-surface rounded-2xl p-6 sm:p-8">
        <div className="pill-verified mb-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium">
          <span className="h-2 w-2 rounded-full bg-[#34D399]" />
          <span className="font-mono">{total}</span>
          <span>Live Verified Fresher Openings</span>
        </div>
        <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-4xl">
          {def.h1}
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#94A3B8] sm:text-base">
          {def.intro}
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          {related.map((rel) => (
            <Link
              key={rel.slug}
              href={`/jobs/${rel.slug}`}
              className="rounded-full border border-[rgba(255,255,255,0.10)] bg-[rgba(9,11,20,0.6)] px-3 py-1 text-xs text-[#CBD5E1] transition-colors hover:border-[#22D3EE]/50 hover:text-[#22D3EE]"
            >
              {rel.shortLabel} ({allCounts[rel.slug] ?? 0})
            </Link>
          ))}
        </div>
      </header>

      <section className="mt-8">
        {jobs.length === 0 ? (
          <div className="glass-surface rounded-xl px-6 py-12 text-center">
            <h2 className="font-heading text-lg font-bold text-[#F8FAFC]">
              No active openings in {def.label} right now
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[#94A3B8]">
              New fresher roles are synced directly from official company ATS boards throughout
              the day. Explore active sectors below while fresh listings roll in.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {otherActiveCategories.slice(0, 6).map((cat) => (
                <Button key={cat.slug} asChild variant="outline" size="sm">
                  <Link href={`/jobs/${cat.slug}`}>
                    {cat.shortLabel} ({allCounts[cat.slug] ?? 0})
                  </Link>
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {jobs.map((job) => {
              const atsMeta = ATS_DISPLAY_META[job.ats_type] ?? ATS_DISPLAY_META.greenhouse;
              const skills = (job.extracted_skills || []).slice(0, 4);
              return (
                <article
                  key={job.id}
                  className="glass-card flex flex-col justify-between gap-4 rounded-xl p-5"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.85)] font-heading text-sm font-bold text-[#F8FAFC]">
                      {getCompanyInitials(job.company_name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate font-heading text-[15px] font-semibold text-[#F8FAFC]">
                        <Link
                          href={`/jobs/role/${encodeURIComponent(job.id)}`}
                          className="transition-colors hover:text-[#22D3EE]"
                        >
                          {job.title}
                        </Link>
                      </h2>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#94A3B8]">
                        <span className="font-medium text-[#CBD5E1]">{job.company_name}</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-[#64748B]" />
                          <span className="line-clamp-1">{job.location}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      style={{
                        color: atsMeta.color,
                        backgroundColor: atsMeta.bg,
                        borderColor: atsMeta.border,
                      }}
                      className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-4"
                    >
                      Direct: {atsMeta.label}
                    </span>
                    <Badge variant="verified">
                      <CheckCircle2 className="h-3 w-3" />
                      Verified 0-Yr Friendly
                    </Badge>
                    <span className="ml-auto inline-flex items-center gap-1 font-mono text-[10px] text-[#64748B]">
                      <Clock className="h-3 w-3" />
                      {formatRelativeTime(job.posted_at)}
                    </span>
                  </div>

                  {skills.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {skills.map((skill) => (
                        <Badge key={skill} variant="mono" className="rounded-md px-2 py-0.5 text-[10px]">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex items-center gap-2 pt-1">
                    <Button asChild variant="gradient" size="sm" className="h-9 flex-1">
                      <a href={job.apply_url} target="_blank" rel="noopener noreferrer">
                        Apply Direct
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-9 flex-1">
                      <Link href={`/jobs/role/${encodeURIComponent(job.id)}`}>
                        View Details
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-9 shrink-0 px-2.5" title="Optional ATS Resume Tailor">
                      <Link href={`/tailor/${encodeURIComponent(job.id)}`} aria-label={`Tailor resume for ${job.title}`}>
                        <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" />
                      </Link>
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-10 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(15,19,34,0.55)] p-5">
        <h2 className="font-heading text-sm font-semibold text-[#F8FAFC]">
          Explore All Fresher Job Categories
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {JOB_CATEGORY_PAGES.map((cat) => (
            <Link
              key={cat.slug}
              href={`/jobs/${cat.slug}`}
              className={`rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                cat.slug === def.slug
                  ? 'border-[#22D3EE]/60 bg-[#06B6D4]/15 font-semibold text-[#67E8F9]'
                  : 'border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.45)] text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {cat.shortLabel}
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
