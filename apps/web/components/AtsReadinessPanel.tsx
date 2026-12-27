'use client';

import React from 'react';
import { CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import type { AtsReadinessReport } from '@fresher-ats/shared';
import { Badge } from '@/components/ui/badge';

export function AtsReadinessPanel({ report }: { report: AtsReadinessReport }) {
  const allPass = report.overallPassCount === report.totalChecks;

  return (
    <div className="glass-card rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className={`h-4 w-4 ${allPass ? 'text-[#34D399]' : 'text-[#22D3EE]'}`} />
          <h2 className="font-heading text-sm font-semibold text-[#F8FAFC]">
            Live ATS Readiness Check
          </h2>
        </div>
        <Badge variant={allPass ? 'verified' : 'cyan'} className="font-mono">
          {report.overallPassCount}/{report.totalChecks} Checks Passed
        </Badge>
      </div>

      {/* 1-page Fill Meter */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
          <span>1-Page Auto-Fit Fill (Tier {report.layoutTier})</span>
          <span className="font-mono text-[#F8FAFC]">{report.estimatedFillPercent}% of A4</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[rgba(9,11,20,0.9)]">
          <div
            className="brand-gradient-bg h-full rounded-full transition-all duration-200"
            style={{ width: `${Math.min(100, report.estimatedFillPercent)}%` }}
          />
        </div>
      </div>

      <div className="space-y-2">
        {report.checks.map((item) => (
          <div
            key={item.id}
            className="flex items-start justify-between gap-2 rounded-lg border border-[rgba(255,255,255,0.07)] bg-[rgba(9,11,20,0.45)] px-3 py-2"
          >
            <div className="flex items-start gap-2">
              {item.status === 'pass' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#34D399]" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FBBF24]" />
              )}
              <div>
                <p className="text-xs font-medium text-[#F8FAFC]">{item.label}</p>
                <p className="text-[11px] leading-snug text-[#94A3B8]">{item.detail}</p>
              </div>
            </div>
            {item.metric ? (
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] ${
                  item.status === 'pass' ? 'pill-verified' : 'pill-trap'
                }`}
              >
                {item.metric}
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
