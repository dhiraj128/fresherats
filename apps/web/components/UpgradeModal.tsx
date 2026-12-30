'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { X, Lock, Sparkles, CheckCircle2, ArrowRight } from 'lucide-react';
import { PLAN_CATALOG } from '@fresher-ats/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export interface UpgradeModalProps {
  open: boolean;
  reason?: string | null;
  message?: string | null;
  onClose: () => void;
}

export function UpgradeModal({ open, reason, message, onClose }: UpgradeModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const headline =
    reason === 'trial_expired'
      ? 'Your 14-Day Free Trial Has Ended'
      : reason === 'auto_apply_limit'
        ? 'Free Auto-Apply Limit Reached (3/3)'
        : reason === 'resume_limit'
          ? 'Free Tailored Resume Limit Reached (3/3)'
          : reason === 'qa_limit'
            ? 'Free Q&A Draft Limit Reached (3/3)'
            : reason === 'plan_limit'
              ? 'Starter Pack Limit Reached'
              : 'Unlock 50% OFF to Continue Applying';

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
      data-testid="upgrade-modal"
      onClick={onClose}
    >
      <div
        className="glass-surface relative w-full max-w-3xl overflow-hidden rounded-2xl border border-[rgba(99,102,241,0.5)] shadow-[0_24px_64px_-12px_rgba(0,0,0,0.9),0_0_40px_-10px_rgba(99,102,241,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-[rgba(255,255,255,0.09)] bg-[linear-gradient(120deg,rgba(79,70,229,0.22),rgba(6,182,212,0.12))] px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <Badge variant="verified" className="font-mono text-[10px]">
                  <Sparkles className="h-3 w-3" />
                  50% OFF Placement Season Offer
                </Badge>
              </div>
              <h2
                id="upgrade-modal-title"
                className="flex items-center gap-2 font-heading text-lg font-extrabold text-[#F8FAFC] sm:text-xl"
              >
                <Lock className="h-4 w-4 shrink-0 text-[#22D3EE]" />
                {headline}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                {message ||
                  'Lock in 50% OFF before your trial ends for uninterrupted Direct-ATS tailoring and auto-applies.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close upgrade modal"
              className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-white/[0.08] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {PLAN_CATALOG.map((plan) => {
              const isPopular = plan.id === 'pro_apply';
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-xl border p-4 ${
                    isPopular
                      ? 'border-[rgba(99,102,241,0.65)] bg-[rgba(99,102,241,0.12)] ring-1 ring-[rgba(99,102,241,0.35)]'
                      : 'border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.65)]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-heading text-sm font-bold leading-snug text-[#F8FAFC]">
                        {plan.name}
                      </span>
                      <span className="shrink-0 whitespace-nowrap rounded-full border border-[#34D399]/40 bg-[#10B981]/20 px-2 py-0.5 font-mono text-[9px] font-bold text-[#34D399]">
                        {plan.discountBadge || '50% OFF'}
                      </span>
                    </div>
                    {plan.highlight ? (
                      <span className="mt-1 inline-block font-mono text-[9px] uppercase tracking-wider text-[#A78BFA]">
                        {plan.highlight}
                      </span>
                    ) : null}

                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="font-mono text-xs text-[#64748B] line-through">
                        ₹{plan.regularPriceInr.toLocaleString('en-IN')}
                      </span>
                      <span className="font-mono text-2xl font-extrabold text-[#F8FAFC]">
                        ₹{plan.priceInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#94A3B8]">{plan.billingLabel}</p>

                    <ul className="mt-3 space-y-1.5 text-[11px] text-[#CBD5E1]">
                      {plan.features.slice(0, 3).map((feat) => (
                        <li key={feat} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-[#34D399]" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Button
                    asChild
                    variant={isPopular ? 'gradient' : 'outline'}
                    size="sm"
                    className="mt-4 w-full text-xs"
                    onClick={onClose}
                  >
                    <Link href={`/pricing?plan=${plan.id}`}>
                      Choose ₹{plan.priceInr}
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </Button>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(255,255,255,0.08)] pt-4 text-[11px] text-[#94A3B8]">
            <span>
              By continuing, you agree to our{' '}
              <Link href="/terms" onClick={onClose} className="underline underline-offset-2 hover:text-[#F8FAFC]">
                Terms
              </Link>
              ,{' '}
              <Link href="/privacy" onClick={onClose} className="underline underline-offset-2 hover:text-[#F8FAFC]">
                Privacy Policy
              </Link>
              , and{' '}
              <Link href="/refund-policy" onClick={onClose} className="underline underline-offset-2 hover:text-[#F8FAFC]">
                Refund Policy
              </Link>
              .
            </span>
            <Link
              href="/pricing"
              onClick={onClose}
              className="font-semibold text-[#22D3EE] hover:underline"
            >
              Compare Full Plans →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
