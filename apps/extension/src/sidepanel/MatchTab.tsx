import React, { useState } from 'react';
import { ScanSearch, FileText, Wand2, CheckCircle2, AlertCircle } from 'lucide-react';
import type { MasterProfile } from '@fresher-ats/shared';
import type { ScannedJobInfo } from '../content/adapters/generic';

interface MatchTabProps {
  profile: MasterProfile | null;
  job: ScannedJobInfo | null;
  score: number;
  matchedKeywords: string[];
  missingSkills: string[];
  scanning: boolean;
  onScan: () => void;
  onSwitchToResume: () => void;
}

export const MatchTab: React.FC<MatchTabProps> = ({
  profile,
  job,
  score,
  matchedKeywords,
  missingSkills,
  scanning,
  onScan,
  onSwitchToResume,
}) => {
  return (
    <div className="space-y-3">
      <div className="glass-card rounded-xl p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#22D3EE]">
              {job ? `${job.atsType.toUpperCase()} DETECTED` : 'NO TAB SCANNED'}
            </p>
            <h2 className="mt-0.5 text-sm font-semibold text-[#F8FAFC]">
              {job?.title || 'Open a Greenhouse, Lever, or Ashby job'}
            </h2>
            {job?.company ? (
              <p className="text-[11px] text-[#94A3B8]">{job.company}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onScan}
            disabled={scanning}
            className="brand-gradient-bg inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
          >
            <ScanSearch className="h-3.5 w-3.5" />
            {scanning ? 'Scanning...' : 'Scan JD'}
          </button>
        </div>
      </div>

      {job ? (
        <div className="glass-card space-y-3 rounded-xl p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#94A3B8]">
              Client-Side ATS Match
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                score >= 70 ? 'pill-verified' : 'pill-trap'
              }`}
            >
              {score}%
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-[#090B14]">
            <div
              className="brand-gradient-bg h-full rounded-full transition-all"
              style={{ width: `${score}%` }}
            />
          </div>

          <div>
            <p className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#34D399]">
              <CheckCircle2 className="h-3 w-3" /> Matched ({matchedKeywords.length})
            </p>
            <div className="flex flex-wrap gap-1">
              {matchedKeywords.length > 0 ? (
                matchedKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="pill-verified rounded px-1.5 py-0.5 font-mono text-[10px]"
                  >
                    {kw}
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-[#64748B]">
                  {profile ? 'No overlapping keywords detected.' : 'Sync your Master Profile first.'}
                </span>
              )}
            </div>
          </div>

          <div>
            <p className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#FBBF24]">
              <AlertCircle className="h-3 w-3" /> Missing ({missingSkills.length})
            </p>
            <div className="flex flex-wrap gap-1">
              {missingSkills.length > 0 ? (
                missingSkills.map((kw) => (
                  <span
                    key={kw}
                    className="pill-trap rounded px-1.5 py-0.5 font-mono text-[10px]"
                  >
                    {kw}
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-[#34D399]">Zero gaps!</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onSwitchToResume}
            className="brand-gradient-bg flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold text-white hover:brightness-110"
          >
            <FileText className="h-3.5 w-3.5" />
            Generate 1-Page ATS PDF →
          </button>
        </div>
      ) : (
        <div className="glass-card rounded-xl p-4 text-center text-xs text-[#94A3B8]">
          <Wand2 className="mx-auto mb-2 h-5 w-5 text-[#A78BFA]" />
          Click <strong className="text-[#F8FAFC]">Scan JD</strong> on any open job page to run
          free deterministic keyword scoring.
        </div>
      )}
    </div>
  );
};
