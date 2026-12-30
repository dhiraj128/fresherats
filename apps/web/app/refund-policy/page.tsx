import React from 'react';
import type { Metadata } from 'next';
import { LegalPageShell, LegalSection } from '@/components/LegalPageShell';
import { absoluteUrl } from '@/lib/seo';
import { SUPPORT_EMAIL } from '@/lib/support-config';

export const metadata: Metadata = {
  title: 'Cancellation & Refund Policy',
  description:
    'Clear refund eligibility, 48-hour unused plan window, billing error resolution, and 5–7 business day refund processing timeline for FresherATS.',
  alternates: { canonical: absoluteUrl('/refund-policy') },
  openGraph: {
    title: 'Cancellation & Refund Policy | FresherATS',
    description:
      '48-hour unused plan refunds, duplicate/billing error resolution, and Razorpay refund timelines on FresherATS.',
    url: absoluteUrl('/refund-policy'),
  },
};

export default function RefundPolicyPage() {
  return (
    <LegalPageShell
      currentPath="/refund-policy"
      title="Cancellation & Refund Policy"
      subtitle="Transparent refund and cancellation terms for all paid digital plans purchased on FresherATS via Razorpay."
    >
      <LegalSection number="1" heading="Refund Eligibility (Unused Plans)">
        <p>
          Full refund requests are accepted within <strong>48 hours of purchase</strong>{' '}
          <em>only if the account has 0 paid usage</em>—meaning:
        </p>
        <ul className="list-disc space-y-2 pl-5 text-[#CBD5E1]">
          <li>No paid applications or auto-applies have been submitted.</li>
          <li>No premium ATS resume downloads or optimizations have been performed.</li>
          <li>No paid plan credits or Interview Prep Kit features have been consumed.</li>
        </ul>
      </LegalSection>

      <LegalSection number="2" heading="Activated / Used Plans">
        <p>
          Once paid features or credits have been activated and used, digital plans are{' '}
          <strong>non-refundable and non-cancellable</strong>. Because our AI tailoring, PDF
          generation, and interview preparation resources are delivered immediately upon use,
          partial refunds cannot be issued after consumption begins.
        </p>
      </LegalSection>

      <LegalSection number="3" heading="Billing Errors & Duplicate Payments">
        <p>
          If you experience a <strong>duplicate payment</strong> or an amount is debited from your
          bank account, card, or UPI without your FresherATS plan being activated, you are
          eligible for resolution or a full refund of the affected transaction when reported
          within <strong>48 hours</strong> along with your Razorpay payment/transaction ID.
        </p>
      </LegalSection>

      <LegalSection number="4" heading="How to Request a Refund & Processing Timeline">
        <p>
          To submit a refund or billing-error request, email{' '}
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="font-medium text-[#67E8F9] hover:underline"
          >
            {SUPPORT_EMAIL}
          </a>{' '}
          with the following details:
        </p>
        <ul className="list-disc space-y-2 pl-5 text-[#CBD5E1]">
          <li>Your registered FresherATS email address.</li>
          <li>Your Razorpay payment ID or transaction reference number.</li>
          <li>A brief description of the issue (unused plan cancellation or billing error).</li>
        </ul>
        <p>
          Once verified and approved, refunds are credited back to the{' '}
          <strong>original payment method within 5–7 business days</strong> (actual posting times
          may vary slightly by your issuing bank or UPI provider).
        </p>
      </LegalSection>
    </LegalPageShell>
  );
}
