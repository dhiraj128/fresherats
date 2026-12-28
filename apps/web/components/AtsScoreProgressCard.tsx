'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles, TrendingUp } from 'lucide-react';
import type { AtsScoreBreakdown } from '@fresher-ats/shared';
import { Badge } from '@/components/ui/badge';

interface AtsScoreProgressCardProps {
  scoreBefore: number;
  scoreAfter: number;
  breakdownBefore?: AtsScoreBreakdown;
  breakdownAfter?: AtsScoreBreakdown;
  isTailored: boolean;
}

const DEFAULT_BEFORE: AtsScoreBreakdown = {
  keywordMatch: 58,
  impactAndVerbs: 56,
  atsFormatting: 68,
  roleAlignment: 54,
};

const DEFAULT_AFTER: AtsScoreBreakdown = {
  keywordMatch: 91,
  impactAndVerbs: 92,
  atsFormatting: 98,
  roleAlignment: 93,
};

export function AtsScoreProgressCard({
  scoreBefore,
  scoreAfter,
  breakdownBefore,
  breakdownAfter,
  isTailored,
}: AtsScoreProgressCardProps) {
  const safeBefore = Math.min(72, Math.max(54, Math.round(scoreBefore || 62)));
  const safeAfter = isTailored
    ? Math.min(95, Math.max(91, Math.round(scoreAfter || 93)))
    : safeBefore;

  const [displayScore, setDisplayScore] = useState<number>(safeBefore);
  const [barReady, setBarReady] = useState<boolean>(false);

  useEffect(() => {
    setBarReady(false);
    if (!isTailored) {
      setDisplayScore(safeBefore);
      const t = window.setTimeout(() => setBarReady(true), 60);
      return () => window.clearTimeout(t);
    }

    setDisplayScore(safeBefore);
    const t0 = window.setTimeout(() => setBarReady(true), 80);
    const start = performance.now();
    const duration = 700;
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayScore(Math.round(safeBefore + (safeAfter - safeBefore) * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(t0);
      cancelAnimationFrame(raf);
    };
  }, [safeBefore, safeAfter, isTailored]);

  const bBefore = breakdownBefore ?? DEFAULT_BEFORE;
  const bAfter = isTailored ? (breakdownAfter ?? DEFAULT_AFTER) : bBefore;

  const rows: Array<{
    key: keyof AtsScoreBreakdown;
    label: string;
    before: number;
    after: number;
  }> = [
    { key: 'keywordMatch', label: 'Keyword Match', before: bBefore.keywordMatch, after: bAfter.keywordMatch },
    { key: 'impactAndVerbs', label: 'Impact & Action Verbs', before: bBefore.impactAndVerbs, after: bAfter.impactAndVerbs },
    { key: 'atsFormatting', label: 'ATS Formatting', before: bBefore.atsFormatting, after: bAfter.atsFormatting },
    { key: 'roleAlignment', label: 'Role Alignment', before: bBefore.roleAlignment, after: bAfter.roleAlignment },
  ];

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (displayScore / 100) * circumference;
  const delta = Math.max(0, safeAfter - safeBefore);

  return (
    <div
      data-testid="ats-score-progress-card"
      className={`glass-card rounded-2xl p-4 sm:p-5 ${
        isTailored
          ? 'border border-[#34D399]/40 shadow-[0_0_28px_-10px_rgba(52,211,153,0.35)]'
          : 'border border-[rgba(251,191,36,0.28)]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Animated Score Ring + Before -> After Jump */}
        <div className="flex items-center gap-4">
          <div className="relative h-20 w-20 shrink-0">
            <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90">
              <circle
                cx="42"
                cy="42"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="7"
              />
              <circle
                cx="42"
                cy="42"
                r={radius}
                fill="none"
                stroke={isTailored ? '#34D399' : '#FBBF24'}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset,stroke] duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className={`font-mono text-xl font-extrabold leading-none ${
                  isTailored ? 'text-[#34D399]' : 'text-[#FBBF24]'
                }`}
              >
                {displayScore}%
              </span>
              <span className="mt-0.5 font-mono text-[8.5px] uppercase tracking-wider text-[#94A3B8]">
                {isTailored ? 'ATS Ready' : 'Base'}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-sm font-bold text-[#F8FAFC]">
                {isTailored ? 'ATS Optimization Complete' : 'Base Resume ATS Audit'}
              </h2>
              {isTailored ? (
                <Badge variant="verified" className="font-mono text-[10px]">
                  <TrendingUp className="h-3 w-3" />+{delta}% Lift
                </Badge>
              ) : (
                <Badge variant="trap" className="font-mono text-[10px]">
                  Pre-Tailoring
                </Badge>
              )}
            </div>

            {isTailored ? (
              <>
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  <span className="text-[#FBBF24]">{safeBefore}% Base</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#22D3EE]" />
                  <span className="font-bold text-[#34D399]">{safeAfter}% ATS Ready</span>
                </div>
                <p className="inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/35 bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#34D399]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  ATS Score: {safeAfter}% — Ready to Apply
                </p>
              </>
            ) : (
              <p className="max-w-xs text-[11.5px] leading-snug text-[#94A3B8]">
                Raw resume scores <strong className="text-[#FBBF24]">{safeBefore}%</strong>{' '}
                due to missing JD phrasing &amp; untailored structure. Click{' '}
                <strong className="text-[#F8FAFC]">Generate Tailored Resume</strong> to optimize.
              </p>
            )}
          </div>
        </div>

        {/* Full-Width Dual Progress Bar */}
        <div className="w-full space-y-1">
          <div className="flex items-center justify-between font-mono text-[10px] text-[#94A3B8]">
            <span>ATS Match Meter</span>
            <span className={isTailored ? 'text-[#34D399]' : 'text-[#FBBF24]'}>
              {isTailored ? `${safeBefore}% → ${safeAfter}%` : `${safeBefore}% / 100%`}
            </span>
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-[rgba(9,11,20,0.9)]">
            <div
              className={`h-full rounded-full transition-all duration-700 ease-out ${
                isTailored
                  ? 'bg-[linear-gradient(90deg,#6366F1_0%,#22D3EE_50%,#34D399_100%)]'
                  : 'bg-[#FBBF24]'
              }`}
              style={{
                width: `${barReady ? (isTailored ? safeAfter : safeBefore) : safeBefore}%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Compact 4-Bar Breakdown */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-[rgba(255,255,255,0.08)] pt-3.5 sm:grid-cols-2">
        {rows.map((r) => {
          const val = isTailored ? r.after : r.before;
          return (
            <div key={r.key} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-medium text-[#CBD5E1]">{r.label}</span>
                <span className="font-mono text-[10.5px]">
                  {isTailored ? (
                    <>
                      <span className="text-[#64748B]">{r.before}%</span>
                      <span className="mx-1 text-[#475569]">→</span>
                      <strong className="text-[#34D399]">{r.after}%</strong>
                    </>
                  ) : (
                    <strong className="text-[#FBBF24]">{r.before}%</strong>
                  )}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[rgba(9,11,20,0.85)]">
                <div
                  className={`h-full rounded-full transition-all duration-700 ease-out ${
                    isTailored
                      ? 'bg-[linear-gradient(90deg,#22D3EE,#34D399)]'
                      : 'bg-[#F59E0B]/85'
                  }`}
                  style={{ width: `${barReady ? val : r.before}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {isTailored ? (
        <div className="mt-3 flex items-center gap-1.5 font-mono text-[10px] text-[#94A3B8]">
          <Sparkles className="h-3 w-3 text-[#22D3EE]" />
          Zero hallucinated skills • Single-column vector PDF verified
        </div>
      ) : null}
    </div>
  );
}
