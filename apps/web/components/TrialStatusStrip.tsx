'use client';

import React from 'react';
import Link from 'next/link';
import { Clock, AlertTriangle, ArrowRight } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';

export function TrialStatusStrip() {
  const { user, loading, isPaid, trial, isConfigured } = useAuth();

  if (loading || !user || isPaid || !trial) return null;
  if (!isConfigured && user.mode !== 'local') return null;

  const resumeLimit = trial.resumeLimit ?? 3;
  const autoApplyLimit = trial.autoApplyLimit ?? 3;
  const ended = trial.isEnded;

  return (
    <div
      data-testid="trial-status-strip"
      className={`relative z-40 border-b backdrop-blur-md ${
        ended
          ? 'border-[#FBBF24]/30 bg-[linear-gradient(90deg,rgba(120,53,15,0.38),rgba(9,11,20,0.88),rgba(79,70,229,0.22))]'
          : 'border-[rgba(99,102,241,0.28)] bg-[linear-gradient(90deg,rgba(17,21,36,0.92),rgba(79,70,229,0.16),rgba(6,182,212,0.14))]'
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-2.5 gap-y-1 px-4 py-1.5 text-center text-[11.5px] font-medium sm:px-6">
        {ended ? (
          <Link
            href="/pricing"
            className="inline-flex flex-wrap items-center justify-center gap-1.5 text-[#FDE68A] transition-colors hover:text-white"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" />
            <span>
              Your 14-Day Free Trial has ended —{' '}
              <strong className="text-[#F8FAFC] underline decoration-[#22D3EE]/70 underline-offset-2">
                Unlock 50% OFF to continue applying
              </strong>
            </span>
            <ArrowRight className="h-3 w-3 shrink-0 text-[#22D3EE]" />
          </Link>
        ) : (
          <Link
            href="/pricing"
            className="inline-flex flex-wrap items-center justify-center gap-1.5 text-[#CBD5E1] transition-colors hover:text-white"
          >
            <Clock className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
            <span className="font-mono text-[11px] sm:text-[11.5px]">
              Free Trial: <strong className="text-[#F8FAFC]">{trial.daysLeft} days left</strong>
              {' • '}Resumes:{' '}
              <strong className="text-[#F8FAFC]">
                {trial.resumesUsed}/{resumeLimit}
              </strong>
              {' • '}Auto-Applies:{' '}
              <strong className="text-[#F8FAFC]">
                {trial.autoAppliesUsed}/{autoApplyLimit}
              </strong>
            </span>
            <span className="text-[#94A3B8]">—</span>
            <span className="font-semibold text-[#34D399] underline decoration-[#34D399]/60 underline-offset-2">
              Lock 50% OFF
            </span>
            <ArrowRight className="h-3 w-3 shrink-0 text-[#34D399]" />
          </Link>
        )}
      </div>
    </div>
  );
}
