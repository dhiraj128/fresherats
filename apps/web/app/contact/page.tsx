import React from 'react';
import type { Metadata } from 'next';
import { Building2, Clock, Mail, MapPin } from 'lucide-react';
import { LegalPageShell } from '@/components/LegalPageShell';
import { absoluteUrl } from '@/lib/seo';
import { SUPPORT_EMAIL } from '@/lib/support-config';

export const metadata: Metadata = {
  title: 'Contact Us',
  description:
    'Contact FresherATS (Sole Proprietorship — Dhiraj Kumar) for product support, account/data requests, or billing inquiries.',
  alternates: { canonical: absoluteUrl('/contact') },
  openGraph: {
    title: 'Contact Us | FresherATS',
    description:
      'Support email, operating hours, business details, and operating location for FresherATS.',
    url: absoluteUrl('/contact'),
  },
};

export default function ContactPage() {
  return (
    <LegalPageShell
      currentPath="/contact"
      title="Contact Us"
      subtitle="Need help with your account, tailored resume, billing, or a broken job link? Reach our support team directly using the official contact details below."
    >
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] p-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[rgba(99,102,241,0.35)] bg-[rgba(99,102,241,0.14)] text-[#A78BFA]">
            <Building2 className="h-5 w-5" />
          </div>
          <h2 className="mt-4 font-heading text-sm font-semibold uppercase tracking-wider text-[#94A3B8]">
            Brand &amp; Business Details
          </h2>
          <p className="mt-1.5 font-heading text-base font-bold text-[#F8FAFC]">
            FresherATS
          </p>
          <p className="mt-0.5 text-sm text-[#CBD5E1]">
            Sole Proprietorship — Dhiraj Kumar
          </p>
        </div>

        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] p-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[rgba(34,211,238,0.35)] bg-[#06B6D4]/12 text-[#22D3EE]">
            <Mail className="h-5 w-5" />
          </div>
          <h2 className="mt-4 font-heading text-sm font-semibold uppercase tracking-wider text-[#94A3B8]">
            Support Email
          </h2>
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="mt-1.5 inline-block break-all font-mono text-sm font-semibold text-[#67E8F9] hover:underline"
          >
            {SUPPORT_EMAIL}
          </a>
          <p className="mt-1 text-xs text-[#94A3B8]">
            For support, refund requests, or account/data deletion inquiries.
          </p>
        </div>

        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] p-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[rgba(52,211,153,0.35)] bg-[#10B981]/12 text-[#34D399]">
            <Clock className="h-5 w-5" />
          </div>
          <h2 className="mt-4 font-heading text-sm font-semibold uppercase tracking-wider text-[#94A3B8]">
            Support Hours
          </h2>
          <p className="mt-1.5 text-sm font-semibold text-[#F8FAFC]">
            Monday – Saturday, 10:00 AM – 6:00 PM IST
          </p>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Typical response time: 24–48 business hours.
          </p>
        </div>

        <div className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.08)] p-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[rgba(251,191,36,0.35)] bg-[#F59E0B]/12 text-[#FBBF24]">
            <MapPin className="h-5 w-5" />
          </div>
          <h2 className="mt-4 font-heading text-sm font-semibold uppercase tracking-wider text-[#94A3B8]">
            Operating Location
          </h2>
          <p className="mt-1.5 text-sm font-semibold text-[#F8FAFC]">
            Patna, Bihar, India
          </p>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Digital SaaS platform serving students across India &amp; Remote.
          </p>
        </div>
      </div>
    </LegalPageShell>
  );
}
