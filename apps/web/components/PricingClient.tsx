'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import {
  CheckCircle2,
  Sparkles,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  Tag,
} from 'lucide-react';
import {
  OFFER_BANNER_TEXT,
  PLAN_CATALOG,
  TRIAL_SUBLINE_TEXT,
  getPlanDisplayName,
  getRollingOfferWindow,
  type PlanDefinition,
  type RollingOfferWindow,
  type StudentReview,
} from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/components/AuthProvider';
import { ReferralCard } from '@/components/ReferralCard';
import { StudentReviewsSection } from '@/components/StudentReviewsSection';

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayConstructor {
  new (options: Record<string, unknown>): { open: () => void };
}

const PLAN_DISPLAY_FEATURES: Record<string, string[]> = {
  starter: [
    '10 AI Tailored Resumes',
    '25 1-Click Auto-Applies',
    'Verified Direct-ATS Job Board & 2+ Yr Trap Filter',
    'Unified Autofill Profile & Application Tracker',
    'Project Bullet Upgrader (5 uses)',
    'Career Analytics Overview',
  ],
  pro_apply: [
    'Unlimited AI Tailored Resumes',
    'Unlimited 1-Click Auto-Applies',
    'Full Kanban & Table Application Tracker',
    'Unlimited Project Bullet Upgrader',
    'LinkedIn Profile Optimizer (PDF + Paste)',
    'Full Career Analytics Dashboard (5 Interactive Graphs)',
  ],
  placement_complete: [
    'Everything in Pro Apply',
    'Proctored Live-Camera AI Mock Interviews (Basic / Medium / Hard) & Integrity Scorecards',
    'Full 5-Tab AI Interview Prep Kit & Unlimited +5 More Questions Drill',
    'Personalized Referral DMs & Cold Recruiter Emails (Outreach Studio)',
  ],
};

interface PricingClientProps {
  initialFocusedPlan?: string | null;
  initialOfferWindow: RollingOfferWindow;
  initialReviews: StudentReview[];
  initialReviewCount: number;
  initialAvgRating: number;
}

export function PricingClient({
  initialFocusedPlan = null,
  initialOfferWindow,
  initialReviews,
  initialReviewCount,
  initialAvgRating,
}: PricingClientProps) {
  const { user, plan: activePlan, isPaid, openAuthModal, refreshProfileMeta } = useAuth();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'warn'; text: string } | null>(null);
  const [offerWindow, setOfferWindow] = useState<RollingOfferWindow>(initialOfferWindow);

  useEffect(() => {
    setOfferWindow(getRollingOfferWindow());
    const id = window.setInterval(() => {
      setOfferWindow(getRollingOfferWindow());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const isLegacyPaid =
    isPaid && !PLAN_CATALOG.some((p) => p.id === activePlan);

  const handleCheckout = async (plan: PlanDefinition) => {
    setNotice(null);

    if (!user) {
      openAuthModal(`/pricing?plan=${plan.id}`);
      return;
    }

    setLoadingPlan(plan.id);
    try {
      const res = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: plan.id }),
      });
      const data = await res.json();

      if (data?.setupPending) {
        setNotice({
          kind: 'warn',
          text:
            data.error ||
            'Checkout keys pending setup — add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in apps/web/.env.local to activate live Razorpay checkout.',
        });
        return;
      }

      if (!res.ok || !data?.orderId) {
        setNotice({
          kind: 'warn',
          text: data?.error || 'Could not initiate Razorpay checkout order.',
        });
        return;
      }

      const Razorpay = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
      if (!Razorpay) {
        setNotice({
          kind: 'warn',
          text: 'Razorpay Checkout SDK is still loading. Please try again in a second.',
        });
        return;
      }

      const rzp = new Razorpay({
        key: data.keyId,
        amount: data.amount,
        currency: data.currency || 'INR',
        name: 'FresherATS',
        description: `${plan.name} — ${plan.billingLabel}`,
        order_id: data.orderId,
        prefill: {
          name: user.fullName,
          email: user.email,
        },
        theme: { color: '#4F46E5' },
        handler: async (response: RazorpayResponse) => {
          const verifyRes = await fetch('/api/payments/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...response,
              plan: plan.id,
            }),
          });
          const verifyData = await verifyRes.json();
          if (verifyRes.ok && verifyData.verified) {
            await refreshProfileMeta();
            setNotice({
              kind: 'success',
              text: `Payment verified! ${plan.name} is now active on your account.`,
            });
          } else {
            setNotice({
              kind: 'warn',
              text: verifyData?.error || 'Payment verification failed. Contact support.',
            });
          }
        },
      });
      rzp.open();
    } catch {
      setNotice({
        kind: 'warn',
        text: 'Network error while reaching checkout endpoint.',
      });
    } finally {
      setLoadingPlan(null);
    }
  };

  return (
    <div className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 sm:pt-10">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />

      {/* Top Rolling Evergreen Offer Banner */}
      <div
        data-testid="offer-banner"
        className="mx-auto mb-8 flex max-w-4xl flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-full border border-[rgba(34,211,238,0.4)] bg-[linear-gradient(90deg,rgba(79,70,229,0.28),rgba(6,182,212,0.2),rgba(16,185,129,0.18))] px-5 py-2 text-center text-xs font-semibold text-[#F8FAFC] shadow-[0_0_28px_-8px_rgba(34,211,238,0.45)]"
      >
        <Tag className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
        <span>{OFFER_BANNER_TEXT}</span>
        <span
          data-testid="offer-countdown"
          suppressHydrationWarning
          className="shrink-0 whitespace-nowrap rounded-full border border-[#34D399]/35 bg-[#090B14]/65 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#34D399]"
        >
          {offerWindow.daysLeft}d {String(offerWindow.hoursLeft).padStart(2, '0')}h{' '}
          {String(offerWindow.minutesLeft).padStart(2, '0')}m left
        </span>
      </div>

      {/* Pricing Header */}
      <div className="mx-auto mb-10 max-w-3xl text-center">
        <h1 className="font-heading text-3xl font-extrabold text-[#F8FAFC] sm:text-4xl">
          Simple, student-first pricing —{' '}
          <span className="brand-gradient-text whitespace-nowrap">zero auto-debit</span>
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#CBD5E1]">
          {TRIAL_SUBLINE_TEXT}
        </p>
      </div>

      {isLegacyPaid ? (
        <div className="pill-verified mx-auto mb-6 flex max-w-3xl items-center gap-2.5 rounded-xl px-4 py-3 text-xs">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            Your legacy plan <strong>{getPlanDisplayName(activePlan)}</strong> is active and
            preserved with full access.
          </span>
        </div>
      ) : null}

      {notice ? (
        <div
          className={`mx-auto mb-8 flex max-w-3xl items-start gap-2.5 rounded-xl px-4 py-3 text-xs ${
            notice.kind === 'success' ? 'pill-verified' : 'pill-trap'
          }`}
        >
          {notice.kind === 'success' ? (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      ) : null}

      {/* Strictly 3 Paid Tiers Grid (No Free Card) */}
      <div
        data-testid="pricing-grid"
        className="mb-10 grid grid-cols-1 gap-6 md:grid-cols-3"
      >
        {PLAN_CATALOG.map((plan) => {
          const isCurrent = isPaid && activePlan === plan.id;
          const isPopular = plan.id === 'pro_apply';
          const isComplete = plan.id === 'placement_complete';
          const isHighlightedByUrl = initialFocusedPlan === plan.id;

          return (
            <div
              key={plan.id}
              data-plan-card={plan.id}
              className={`glass-card relative flex flex-col justify-between rounded-2xl p-6 transition-transform duration-200 ${
                isPopular
                  ? 'border-[rgba(99,102,241,0.65)] shadow-aurora-glow ring-1 ring-[rgba(99,102,241,0.4)] md:-translate-y-1.5'
                  : isComplete
                    ? 'border-[rgba(34,211,238,0.45)]'
                    : ''
              } ${isHighlightedByUrl ? 'ring-2 ring-[#22D3EE]/70' : ''}`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-heading text-lg font-bold text-[#F8FAFC]">
                    {plan.name}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0 whitespace-nowrap rounded-full border border-[#34D399]/45 bg-[#10B981]/20 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wide text-[#34D399]">
                      {plan.discountBadge || '50% OFF'}
                    </span>
                    {plan.highlight ? (
                      <Badge variant="greenhouse" className="shrink-0">
                        {plan.highlight}
                      </Badge>
                    ) : isCurrent ? (
                      <Badge variant="verified" className="shrink-0">
                        Current
                      </Badge>
                    ) : null}
                  </div>
                </div>

                {/* Crossed-out regular price + Actual 50% OFF Price */}
                <div className="mt-4">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-base font-medium text-[#64748B] line-through">
                      ₹{plan.regularPriceInr.toLocaleString('en-IN')}
                    </span>
                    <p className="font-mono text-4xl font-extrabold text-[#F8FAFC]">
                      ₹{plan.priceInr.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-[#94A3B8]">
                    {plan.billingLabel}
                  </p>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#94A3B8]">
                  {plan.description}
                </p>

                <ul className="mt-5 space-y-2.5 text-xs text-[#CBD5E1]">
                  {(PLAN_DISPLAY_FEATURES[plan.id] ?? plan.features).map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      {isComplete || isPopular ? (
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
                      ) : (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#34D399]" />
                      )}
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7">
                <Button
                  variant={isPopular || isComplete ? 'gradient' : 'outline'}
                  size="default"
                  className="w-full"
                  disabled={loadingPlan === plan.id || isCurrent}
                  onClick={() => void handleCheckout(plan)}
                >
                  {loadingPlan === plan.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  {isCurrent
                    ? 'Active Plan'
                    : `Get ${plan.name} — ₹${plan.priceInr.toLocaleString('en-IN')}`}
                </Button>
                <p className="mt-2.5 text-center text-[11px] leading-relaxed text-[#64748B]">
                  By continuing, you agree to our{' '}
                  <Link href="/terms" className="underline decoration-[#64748B]/60 underline-offset-2 hover:text-[#CBD5E1]">
                    Terms
                  </Link>
                  ,{' '}
                  <Link href="/privacy" className="underline decoration-[#64748B]/60 underline-offset-2 hover:text-[#CBD5E1]">
                    Privacy Policy
                  </Link>
                  , and{' '}
                  <Link href="/refund-policy" className="underline decoration-[#64748B]/60 underline-offset-2 hover:text-[#CBD5E1]">
                    Refund Policy
                  </Link>
                  .
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Student Reviews & Feedback (directly below the 3 pricing cards, above ReferralCard) */}
      <div className="mb-10">
        <StudentReviewsSection
          id="pricing-student-reviews"
          initialReviews={initialReviews}
          initialCount={initialReviewCount}
          initialAverageRating={initialAvgRating}
        />
      </div>

      {/* Give 3, Get 3 Referral Card */}
      <ReferralCard />
    </div>
  );
}
