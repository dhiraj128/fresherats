import React from 'react';
import Link from 'next/link';
import { Mail, ExternalLink } from 'lucide-react';
import { JOB_CATEGORY_PAGES } from '@/lib/seo';
import { SUPPORT_EMAIL } from '@/lib/support-config';

export function SiteFooter() {
  return (
    <footer className="relative z-10 mt-12 border-t border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.88)] backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand */}
          <div className="md:col-span-4">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <img
                src="/icon-96.png"
                alt="FresherATS"
                width={36}
                height={36}
                className="h-9 w-9 shrink-0 rounded-lg"
              />
              <span className="font-heading text-lg font-bold tracking-tight text-[#F8FAFC]">
                FresherATS
              </span>
            </Link>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-[#94A3B8]">
              Verified fresher, 0–1 year, graduate, and internship jobs in India &amp; Remote
              directly from official company ATS career pages — zero aggregators, no middlemen.
            </p>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="mt-4 inline-flex items-center gap-1.5 text-xs text-[#67E8F9] hover:underline"
            >
              <Mail className="h-3.5 w-3.5 shrink-0" />
              {SUPPORT_EMAIL}
            </a>
          </div>

          {/* Category Subfolder Links (SEO internal linking) */}
          <div className="md:col-span-5">
            <h2 className="font-heading text-xs font-semibold uppercase tracking-wider text-[#F8FAFC]">
              Browse Fresher Jobs by Category
            </h2>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-[#94A3B8]">
              {JOB_CATEGORY_PAGES.map((cat) => (
                <li key={cat.slug}>
                  <Link
                    href={`/jobs/${cat.slug}`}
                    className="transition-colors hover:text-[#22D3EE]"
                  >
                    {cat.shortLabel}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Platform Links */}
          <div className="md:col-span-3">
            <h2 className="font-heading text-xs font-semibold uppercase tracking-wider text-[#F8FAFC]">
              Platform
            </h2>
            <ul className="mt-3 space-y-2 text-xs text-[#94A3B8]">
              <li>
                <Link href="/jobs" className="transition-colors hover:text-[#22D3EE]">
                  All Job Categories
                </Link>
              </li>
              <li>
                <Link href="/extension" className="transition-colors hover:text-[#22D3EE]">
                  Chrome Extension
                </Link>
              </li>
              <li>
                <Link href="/tailor/custom" className="transition-colors hover:text-[#22D3EE]">
                  Resume Studio
                </Link>
              </li>
              <li>
                <Link href="/prep" className="transition-colors hover:text-[#22D3EE]">
                  Interview Prep
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="transition-colors hover:text-[#22D3EE]">
                  Pricing
                </Link>
              </li>
              <li>
                <Link href="/status" className="transition-colors hover:text-[#22D3EE]">
                  System Status
                </Link>
              </li>
              <li>
                <a
                  href="/sitemap.xml"
                  className="inline-flex items-center gap-1 transition-colors hover:text-[#22D3EE]"
                >
                  XML Sitemap
                  <ExternalLink className="h-3 w-3" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-4 border-t border-[rgba(255,255,255,0.06)] pt-6 text-xs text-[#94A3B8]">
          <div className="flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-heading font-semibold text-[#F8FAFC]">FresherATS</span>
              <span className="text-[#475569]">•</span>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="text-[#67E8F9] transition-colors hover:underline"
              >
                {SUPPORT_EMAIL}
              </a>
            </div>
            <nav
              aria-label="Legal and support"
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] sm:text-xs"
            >
              <Link href="/terms" className="whitespace-nowrap transition-colors hover:text-[#22D3EE]">
                Terms &amp; Conditions
              </Link>
              <span className="text-[#475569]" aria-hidden="true">·</span>
              <Link href="/privacy" className="whitespace-nowrap transition-colors hover:text-[#22D3EE]">
                Privacy Policy
              </Link>
              <span className="text-[#475569]" aria-hidden="true">·</span>
              <Link href="/refund-policy" className="whitespace-nowrap transition-colors hover:text-[#22D3EE]">
                Cancellation &amp; Refund Policy
              </Link>
              <span className="text-[#475569]" aria-hidden="true">·</span>
              <Link href="/contact" className="whitespace-nowrap transition-colors hover:text-[#22D3EE]">
                Contact Us
              </Link>
            </nav>
          </div>
          <div className="flex flex-col items-start justify-between gap-1 text-[11px] text-[#64748B] sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} FresherATS. Direct company ATS listings only.</p>
            <p>Greenhouse • Lever • Ashby • SmartRecruiters • Workable • Recruitee • Workday</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
