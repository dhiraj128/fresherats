import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Clock, ExternalLink, MapPin, Sparkles } from 'lucide-react';
import { ATS_DISPLAY_META } from '@fresher-ats/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { fetchActiveJobDetail } from '@/lib/jobs-seo';
import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  buildJobPostingJsonLd,
  JOB_CATEGORY_PAGES,
} from '@/lib/seo';
import { formatRelativeTime, getCompanyInitials } from '@/lib/utils';

export const revalidate = 1800;

function stripHtmlForDisplay(raw: string): string {
  return (raw || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ jobId: string }>;
}): Promise<Metadata> {
  const { jobId } = await params;
  const job = await fetchActiveJobDetail(decodeURIComponent(jobId));
  if (!job) {
    return {
      title: 'Job Opening Closed',
      robots: { index: false, follow: false },
    };
  }
  const url = absoluteUrl(`/jobs/role/${encodeURIComponent(job.id)}`);
  const title = `${job.title} at ${job.company_name} (${job.location})`;
  const description = `Apply directly to ${job.title} at ${job.company_name} in ${job.location} via the official ${job.ats_type} company career page. Verified fresher opening on FresherATS.`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: `${title} | FresherATS`,
      description,
      url,
      type: 'article',
      siteName: 'FresherATS',
      images: ['/opengraph-image.png'],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | FresherATS`,
      description,
      images: ['/twitter-image.png'],
    },
  };
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = await params;
  const job = await fetchActiveJobDetail(decodeURIComponent(jobId));
  if (!job) {
    notFound();
  }

  const atsMeta = ATS_DISPLAY_META[job.ats_type] ?? ATS_DISPLAY_META.greenhouse;
  const catPage = JOB_CATEGORY_PAGES.find(
    (c) => c.filterType === 'category' && c.filterValue === job.role_category
  );
  const canonicalUrl = absoluteUrl(`/jobs/role/${encodeURIComponent(job.id)}`);
  const cleanJd = stripHtmlForDisplay(job.jd_text);

  const breadcrumbItems = [
    { name: 'Home', path: '/' },
    { name: 'Jobs', path: '/jobs' },
    ...(catPage ? [{ name: catPage.label, path: `/jobs/${catPage.slug}` }] : []),
    { name: `${job.title} — ${job.company_name}`, path: `/jobs/role/${encodeURIComponent(job.id)}` },
  ];
  const breadcrumbJsonLd = JSON.stringify(buildBreadcrumbJsonLd(breadcrumbItems)).replace(
    /</g,
    '\\u003c'
  );
  const jobPostingObj = buildJobPostingJsonLd(job, canonicalUrl);
  const jobPostingJsonLd = jobPostingObj
    ? JSON.stringify(jobPostingObj).replace(/</g, '\\u003c')
    : null;

  return (
    <main className="relative z-10 mx-auto max-w-4xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }}
      />
      {jobPostingJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jobPostingJsonLd }}
        />
      ) : null}

      <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-[#94A3B8]">
        <Link href="/" className="hover:text-[#F8FAFC]">
          Home
        </Link>
        <span className="text-[#64748B]">/</span>
        <Link href="/jobs" className="hover:text-[#F8FAFC]">
          Jobs
        </Link>
        {catPage ? (
          <>
            <span className="text-[#64748B]">/</span>
            <Link href={`/jobs/${catPage.slug}`} className="hover:text-[#F8FAFC]">
              {catPage.shortLabel}
            </Link>
          </>
        ) : null}
        <span className="text-[#64748B]">/</span>
        <span className="truncate text-[#E2E8F0]">{job.company_name}</span>
      </nav>

      <article className="glass-surface rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[rgba(255,255,255,0.12)] bg-[rgba(9,11,20,0.9)] font-heading text-lg font-bold text-[#F8FAFC]">
              {getCompanyInitials(job.company_name)}
            </div>
            <div>
              <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-3xl">
                {job.title}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#CBD5E1]">
                <span className="font-semibold">{job.company_name}</span>
                <span className="inline-flex items-center gap-1 text-[#94A3B8]">
                  <MapPin className="h-3.5 w-3.5" />
                  {job.location}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-xs text-[#64748B]">
                  <Clock className="h-3.5 w-3.5" />
                  {formatRelativeTime(job.posted_at)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span
            style={{
              color: atsMeta.color,
              backgroundColor: atsMeta.bg,
              borderColor: atsMeta.border,
            }}
            className="inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium"
          >
            Direct: {atsMeta.label} Career Page
          </span>
          {job.is_true_fresher ? (
            <Badge variant="verified">
              <CheckCircle2 className="h-3 w-3" />
              Verified 0-Yr Friendly
            </Badge>
          ) : null}
          <Badge variant="default">{job.role_category}</Badge>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button asChild variant="gradient" size="lg" className="flex-1">
            <a href={job.apply_url} target="_blank" rel="noopener noreferrer">
              Apply Direct on {atsMeta.label}
              <ExternalLink className="h-4 w-4" />
            </a>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href={`/tailor/${encodeURIComponent(job.id)}`}>
              <Sparkles className="h-4 w-4 text-[#A78BFA]" />
              Optional: Tailor Resume
            </Link>
          </Button>
        </div>

        {job.extracted_skills && job.extracted_skills.length > 0 ? (
          <div className="mt-6">
            <h2 className="font-heading text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Skills Mentioned
            </h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {job.extracted_skills.map((skill) => (
                <Badge key={skill} variant="mono" className="rounded-md px-2.5 py-1 text-xs">
                  {skill}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-8 border-t border-[rgba(255,255,255,0.08)] pt-6">
          <h2 className="font-heading text-lg font-bold text-[#F8FAFC]">
            Job Description
          </h2>
          <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#CBD5E1]">
            {cleanJd ||
              `Apply directly on ${job.company_name}'s official ${atsMeta.label} career page for the full role description and application form.`}
          </div>
        </div>
      </article>

      <div className="mt-6">
        <Link
          href={catPage ? `/jobs/${catPage.slug}` : '/jobs'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22D3EE] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to {catPage ? catPage.label : 'all fresher jobs'}
        </Link>
      </div>
    </main>
  );
}
