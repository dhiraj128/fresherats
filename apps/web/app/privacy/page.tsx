import React from 'react';
import type { Metadata } from 'next';
import { LegalPageShell, LegalSection } from '@/components/LegalPageShell';
import { absoluteUrl } from '@/lib/seo';
import { SUPPORT_EMAIL } from '@/lib/support-config';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'Learn how FresherATS collects, uses, secures, and deletes your account data, uploaded resumes, and Razorpay payment information.',
  alternates: { canonical: absoluteUrl('/privacy') },
  openGraph: {
    title: 'Privacy Policy | FresherATS',
    description:
      'Data collection, strict no-sale commitment, Razorpay payment security, and deletion requests for FresherATS.',
    url: absoluteUrl('/privacy'),
  },
};

export default function PrivacyPage() {
  return (
    <LegalPageShell
      currentPath="/privacy"
      title="Privacy Policy"
      subtitle="FresherATS respects your privacy. This policy explains what data we collect, how we use it, how payments are protected through Razorpay, and how you can delete your data anytime."
    >
      <LegalSection number="1" heading="Information We Collect">
        <p>To operate our ATS scoring, resume tailoring, and job-application features, we collect:</p>
        <ul className="list-disc space-y-2 pl-5 text-[#CBD5E1]">
          <li>
            <strong>Account Details:</strong> Your email address, display name, and authentication
            identifier provided when signing in with Google or Email &amp; Password.
          </li>
          <li>
            <strong>Profile &amp; Resume Content:</strong> Basic profile information, education,
            work/project history, skills, and resumes you upload or paste into Resume Studio.
          </li>
          <li>
            <strong>Job Preferences &amp; Application Records:</strong> Saved job roles, tailored
            resume outputs, ATS match scores, and application statuses you track in your account.
          </li>
          <li>
            <strong>Usage Logs:</strong> Standard platform usage logs (such as feature credit
            consumption, timestamps, and error diagnostics) required to enforce trial/plan limits
            and keep the platform reliable.
          </li>
        </ul>
      </LegalSection>

      <LegalSection number="2" heading="How Data Is Used">
        <p>
          We use your information <strong>strictly to deliver, personalize, and improve
          FresherATS services</strong>—including generating tailored resumes, computing ATS
          scores, powering optional Chrome extension autofill, managing your plan entitlements,
          and responding to support tickets.
        </p>
        <p>
          <strong>Your personal data is never sold</strong>, rented, or traded to third-party data
          brokers, lead-generation agencies, or spammers.
        </p>
      </LegalSection>

      <LegalSection number="3" heading="Payment Security">
        <p>
          All payments on FresherATS are processed securely through <strong>Razorpay</strong> over
          encrypted HTTPS/TLS channels in compliance with industry security standards.
        </p>
        <p>
          FresherATS <strong>never views, processes, or stores</strong> your credit/debit card
          numbers, CVV, bank account passwords, or UPI PINs. We store only non-sensitive payment
          references (such as Razorpay order ID, payment ID, plan selected, amount paid, and
          payment status) needed to activate your plan and resolve billing inquiries.
        </p>
      </LegalSection>

      <LegalSection number="4" heading="Data Control & Deletion">
        <p>
          You retain full control over your personal data and uploaded resumes. You may update
          your profile details directly inside the app, or email{' '}
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="font-medium text-[#67E8F9] hover:underline"
          >
            {SUPPORT_EMAIL}
          </a>{' '}
          anytime from your registered email address to request an update or{' '}
          <strong>permanent deletion</strong> of your account, profile, and uploaded resume data.
        </p>
        <p>
          Upon verifying your request, we permanently remove your personal data from active
          application databases, retaining only minimal transaction records where legally
          required for accounting or tax compliance in India.
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
