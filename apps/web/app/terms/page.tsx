import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPageShell, LegalSection } from '@/components/LegalPageShell';
import { absoluteUrl } from '@/lib/seo';
import { SUPPORT_EMAIL } from '@/lib/support-config';

export const metadata: Metadata = {
  title: 'Terms & Conditions',
  description:
    'Terms & Conditions governing use of FresherATS resume optimization, direct-ATS job discovery, account rules, the 1-Month Support Guarantee, and Patna, Bihar jurisdiction.',
  alternates: { canonical: absoluteUrl('/terms') },
  openGraph: {
    title: 'Terms & Conditions | FresherATS',
    description:
      'Service scope, 1-Month Support Guarantee, account & usage rules, and governing law for FresherATS.',
    url: absoluteUrl('/terms'),
  },
};

export default function TermsPage() {
  return (
    <LegalPageShell
      currentPath="/terms"
      title="Terms & Conditions"
      subtitle="Please read these terms carefully before accessing or purchasing any plan on FresherATS. By creating an account or using the platform, you agree to be bound by these terms."
    >
      <LegalSection number="1" heading="Service Scope">
        <p>
          FresherATS is an AI-powered resume optimization, ATS alignment, interview preparation,
          and job-application assistance platform designed for students and early-career
          candidates. We curate links to publicly available openings directly from third-party
          company career pages and provide productivity tools to help you tailor resumes and
          track applications efficiently.
        </p>
        <p>
          FresherATS is not a recruitment agency, staffing firm, or employer. We do not guarantee
          interview calls, shortlists, job offers, or compensation outcomes. Final shortlisting,
          assessment, and hiring decisions rest solely with the respective third-party employers.
        </p>
      </LegalSection>

      <LegalSection number="2" heading="1-Month Support Guarantee">
        <p>
          Eligible <strong>1-Month Plan</strong> users who complete{' '}
          <strong>100% of their FresherATS profile</strong>, follow our platform resume and
          application guidelines, and actively use the platform consistently throughout the full
          30-day billing period qualify for a{' '}
          <strong>complimentary access extension</strong> (not a cash refund).
        </p>
        <p>
          To request verification for the complimentary extension, please email{' '}
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="font-medium text-[#67E8F9] hover:underline"
          >
            {SUPPORT_EMAIL}
          </a>{' '}
          from your registered email address after completing the 30-day usage period. Extensions
          are granted after our team verifies profile completion and consistent platform activity.
        </p>
      </LegalSection>

      <LegalSection number="3" heading="Account & Usage Rules">
        <ul className="list-disc space-y-2 pl-5 text-[#CBD5E1]">
          <li>
            <strong>Currency &amp; Pricing:</strong> All plan prices on FresherATS are listed and
            charged in <strong>Indian Rupees (INR)</strong>.
          </li>
          <li>
            <strong>Single User Account:</strong> Accounts are strictly{' '}
            <strong>1 account per individual</strong>. You are responsible for keeping your login
            credentials secure and for all activity conducted under your account.
          </li>
          <li>
            <strong>Prohibited Conduct:</strong> Credential sharing, automated scraping, crawling,
            reverse-engineering, reselling access, submitting false information, attempting to
            bypass plan/trial limits, or any form of platform abuse is strictly prohibited.
          </li>
          <li>
            <strong>Enforcement:</strong> FresherATS reserves the right to suspend or permanently
            terminate accounts that violate these terms, without obligation to refund unused time
            resulting from misuse.
          </li>
        </ul>
      </LegalSection>

      <LegalSection number="4" heading="Refunds, Privacy & Related Policies">
        <p>
          Your use of FresherATS is also governed by our{' '}
          <Link href="/privacy" className="font-medium text-[#67E8F9] hover:underline">
            Privacy Policy
          </Link>{' '}
          and our{' '}
          <Link href="/refund-policy" className="font-medium text-[#67E8F9] hover:underline">
            Cancellation &amp; Refund Policy
          </Link>
          . Please review those pages for full details on data handling, payment security, and
          refund eligibility.
        </p>
      </LegalSection>

      <LegalSection number="5" heading="Governing Law & Jurisdiction">
        <p>
          These Terms &amp; Conditions are governed by and construed in accordance with the{' '}
          <strong>laws of India</strong>. Any dispute, claim, or legal proceeding arising out of
          or relating to FresherATS shall be subject to the exclusive jurisdiction of the courts
          located in <strong>Patna, Bihar, India</strong>.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
