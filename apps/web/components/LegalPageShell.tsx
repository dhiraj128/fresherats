import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Mail, Calendar } from 'lucide-react';
import { SUPPORT_EMAIL } from '@/lib/support-config';

export interface LegalNavItem {
  href: string;
  label: string;
}

const LEGAL_NAV: LegalNavItem[] = [
  { href: '/terms', label: 'Terms & Conditions' },
  { href: '/privacy', label: 'Privacy Policy' },
  { href: '/refund-policy', label: 'Cancellation & Refund Policy' },
  { href: '/contact', label: 'Contact Us' },
];

export const LEGAL_LAST_UPDATED = 'December 30, 2026';

interface LegalPageShellProps {
  currentPath: '/terms' | '/privacy' | '/refund-policy' | '/contact';
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function LegalPageShell({
  currentPath,
  title,
  subtitle,
  children,
}: LegalPageShellProps) {
  return (
    <main className="relative z-10 mx-auto max-w-4xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <div className="mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:text-[#22D3EE]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to FresherATS
        </Link>
      </div>

      {/* Header */}
      <header className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.1)] p-6 sm:p-8">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(34,211,238,0.3)] bg-[#06B6D4]/10 px-3 py-1 font-mono text-[11px] font-medium text-[#67E8F9]">
          <Calendar className="h-3 w-3 shrink-0" />
          Last updated: {LEGAL_LAST_UPDATED}
        </div>
        <h1 className="mt-4 font-heading text-2xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-4xl">
          {title}
        </h1>
        <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#94A3B8]">
          {subtitle}
        </p>

        {/* Cross-links between all 4 policy/support pages */}
        <nav
          aria-label="Legal and support pages"
          className="mt-6 flex flex-wrap gap-2 border-t border-[rgba(255,255,255,0.08)] pt-4"
        >
          {LEGAL_NAV.map((item) => {
            const active = item.href === currentPath;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={
                  active
                    ? 'rounded-lg border border-[rgba(99,102,241,0.5)] bg-[rgba(99,102,241,0.18)] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC]'
                    : 'rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.5)] px-3 py-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:border-[rgba(34,211,238,0.35)] hover:text-[#F8FAFC]'
                }
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Body Sections */}
      <div className="mt-6 space-y-5">{children}</div>

      {/* Consistent Support Callout */}
      <div className="mt-8 flex flex-col items-start justify-between gap-3 rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(15,19,34,0.6)] p-5 sm:flex-row sm:items-center">
        <div>
          <p className="font-heading text-sm font-semibold text-[#F8FAFC]">
            Questions about this policy?
          </p>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Reach our support team Monday – Saturday, 10:00 AM – 6:00 PM IST.
          </p>
        </div>
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[rgba(34,211,238,0.35)] bg-[#06B6D4]/10 px-3.5 py-2 text-xs font-semibold text-[#67E8F9] transition-colors hover:bg-[#06B6D4]/20"
        >
          <Mail className="h-3.5 w-3.5 shrink-0" />
          {SUPPORT_EMAIL}
        </a>
      </div>
    </main>
  );
}

export function LegalSection({
  number,
  heading,
  children,
}: {
  number: string;
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <section className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] p-6 sm:p-7">
      <h2 className="flex items-baseline gap-2.5 font-heading text-lg font-bold text-[#F8FAFC]">
        <span className="font-mono text-sm font-semibold text-[#22D3EE]">{number}.</span>
        <span>{heading}</span>
      </h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-[#CBD5E1]">
        {children}
      </div>
    </section>
  );
}
