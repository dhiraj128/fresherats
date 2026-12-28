import React from 'react';
import { getRollingOfferWindow } from '@fresher-ats/shared';
import { PricingClient } from '@/components/PricingClient';
import { loadApprovedStudentReviews } from '@/lib/reviews';

export const dynamic = 'force-dynamic';

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const [params, reviewData] = await Promise.all([
    searchParams,
    loadApprovedStudentReviews(),
  ]);
  const initialOfferWindow = getRollingOfferWindow();

  return (
    <PricingClient
      initialFocusedPlan={params.plan ?? null}
      initialOfferWindow={initialOfferWindow}
      initialReviews={reviewData.reviews}
      initialReviewCount={reviewData.count}
      initialAvgRating={reviewData.averageRating}
    />
  );
}
