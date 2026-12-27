'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import {
  CheckCircle2,
  Sparkles,
  Loader2,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { PLAN_CATALOG, type PlanDefinition } from '@fresher-ats/shared';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/components/AuthProvider';
import { ReferralCard } from '@/components/ReferralCard';

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayConstructor {
  new (options: Record<string, unknown>): { open: () => void };
}

export default function PricingPage() {
  const { user, plan: activePlan, isPaid, signInWithGoogle, refreshProfileMeta } = useAuth();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'warn'; text: string } | null>(null);

  const handleCheckout = async (plan: PlanDefinition) => {
    if (plan.id === 'free') return;
    setNotice(null);

    if (!user) {
      await signInWithGoogle();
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
    <div className="relative z-10 mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />

      <div className="mx-auto mb-10 max-w-2xl text-center">
        <Badge variant="greenhouse" className="mb-3">
          India Student-First Pricing • Zero Hidden Auto-Debit
        </Badge>
        <h1 className="font-heading text-3xl font-extrabold text-[#F8FAFC] sm:text-4xl">
          Apply smarter with <span className="brand-gradient-text">zero fluff</span>
        </h1>
        <p className="mt-3 text-sm text-[#94A3B8]">
          Free Starter gives you the unlimited Direct-ATS job board plus{' '}
          <strong className="text-[#F8FAFC]">3 lifetime free AI tailored resumes</strong>.
          Upgrade when you are ready for full off-campus sprints.
        </p>
      </div>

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

      {/* 4-Tier Grid */}
      <div className="mb-10 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
        {PLAN_CATALOG.map((plan) => {
          const isCurrent =
            (plan.id === 'free' && !isPaid) || (isPaid && activePlan === plan.id);
          const isPopular = plan.id === 'placement_season';
          const isComplete = plan.id === 'placement_complete';

          return (
            <div
              key={plan.id}
              className={`glass-card flex flex-col justify-between rounded-2xl p-6 ${
                isPopular
                  ? 'border-[rgba(99,102,241,0.6)] shadow-aurora-glow ring-1 ring-[rgba(99,102,241,0.35)]'
                  : isComplete
                    ? 'border-[rgba(34,211,238,0.45)]'
                    : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-heading text-lg font-bold text-[#F8FAFC]">
                    {plan.name}
                  </h2>
                  {plan.highlight ? (
                    <Badge variant={isPopular ? 'greenhouse' : 'cyan'} className="shrink-0">
                      {plan.highlight}
                    </Badge>
                  ) : isCurrent ? (
                    <Badge variant="verified" className="shrink-0">
                      Current
                    </Badge>
                  ) : null}
                </div>

                <div className="mt-3">
                  <p className="font-mono text-3xl font-bold text-[#F8FAFC]">
                    ₹{plan.priceInr}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#94A3B8]">
                    {plan.billingLabel}
                  </p>
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-[#94A3B8]">
                  {plan.description}
                </p>

                <ul className="mt-5 space-y-2.5 text-xs text-[#CBD5E1]">
                  {plan.features.map((feat) => (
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
                {plan.id === 'free' ? (
                  <Button asChild variant="outline" size="default" className="w-full">
                    <Link href="/">{isCurrent ? 'Browse Live Jobs' : 'Included Free'}</Link>
                  </Button>
                ) : (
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
                      : plan.id === 'apply_pass'
                        ? 'Get Apply Pass — ₹149'
                        : plan.id === 'placement_season'
                          ? 'Get Season Pass — ₹399'
                          : 'Get Placement Complete — ₹599'}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Give 3, Get 3 Referral Card */}
      <ReferralCard />
    </div>
  );
}
