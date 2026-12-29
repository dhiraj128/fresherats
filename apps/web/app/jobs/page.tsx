import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Briefcase } from 'lucide-react';
import { fetchAllSeoCategoryCounts } from '@/lib/jobs-seo';
import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  JOB_CATEGORY_PAGES,
} from '@/lib/seo';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Browse Fresher Jobs & Internships by Category',
  description:
    'Explore verified 0–1 year fresher jobs and internships across Software Engineering, Data & Analytics, AI/ML, Cloud/DevOps/QA, Product, Finance, Business/Ops, Core Engineering, and Remote — directly from official company ATS career pages.',
  alternates: {
    canonical: absoluteUrl('/jobs'),
  },
};

export default async function JobsDirectoryPage() {
  const counts = await fetchAllSeoCategoryCounts();
  const breadcrumbJsonLd = JSON.stringify(
    buildBreadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Jobs', path: '/jobs' },
    ])
  ).replace(/</g, '\\u003c');

  return (
    <main className="relative z-10 mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }}
      />

      <nav aria-label="Breadcrumb" className="mb-5 text-xs text-[#94A3B8]">
        <Link href="/" className="hover:text-[#F8FAFC]">
          Home
        </Link>
        <span className="mx-2 text-[#64748B]">/</span>
        <span className="text-[#E2E8F0]">Job Categories</span>
      </nav>

      <header className="max-w-3xl">
        <div className="pill-verified mb-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium">
          <Briefcase className="h-3.5 w-3.5" />
          Direct Official Company ATS Portals
        </div>
        <h1 className="font-heading text-3xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-4xl">
          Verified Fresher Jobs &amp; Internships by Category
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#94A3B8] sm:text-base">
          Choose a career track below to browse live 0–1 year, graduate, and internship openings
          across India &amp; Remote. Every link goes straight to the employer’s official ATS page.
        </p>
      </header>

      <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {JOB_CATEGORY_PAGES.map((cat) => {
          const count = counts[cat.slug] ?? 0;
          return (
            <Link
              key={cat.slug}
              href={`/jobs/${cat.slug}`}
              className="glass-card group flex flex-col justify-between rounded-xl p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-heading text-base font-bold text-[#F8FAFC] group-hover:text-[#22D3EE]">
                    {cat.label}
                  </span>
                  <span className="rounded-full border border-[rgba(34,211,238,0.3)] bg-[#06B6D4]/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#67E8F9]">
                    {count}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
                  {cat.intro}
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#22D3EE]">
                View openings
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </section>
    </main>
  );
}
