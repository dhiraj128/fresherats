import React from 'react';
import { ScanSearch, FileText, Wand2, CheckCircle2, AlertCircle, Target } from 'lucide-react';
import type { MasterProfile } from '@fresher-ats/shared';
import type { ScannedJobInfo } from '../content/adapters/generic';

interface MatchTabProps {
  profile: MasterProfile | null;
  job: ScannedJobInfo | null;
  score: number;
  matchedKeywords: string[];
  missingSkills: string[];
  extractedSkills: string[];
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
  extractedSkills,
  scanning,
  onScan,
  onSwitchToResume,
}) => {
  const matchedSet = new Set(matchedKeywords.map((s) => s.toLowerCase()));

  return (
    <div className="space-y-3">
      <div className="glass-card rounded-xl p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#22D3EE]">
              {job ? `${job.atsType.toUpperCase()} DETECTED` : 'NO TAB SCANNED'}
            </p>
            <h2 className="mt-0.5 text-sm font-semibold leading-snug text-[#F8FAFC]">
              {job?.title || 'Open any supported ATS job page'}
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

        {job ? (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-[rgba(34,211,238,0.25)] bg-[rgba(9,11,20,0.65)] px-2.5 py-1.5 text-[10px]">
            <Target className="h-3 w-3 shrink-0 text-[#22D3EE]" />
            <span className="truncate text-[#CBD5E1]">
              Target Header: <strong className="text-[#F8FAFC]">{job.title}</strong>
            </span>
          </div>
        ) : null}
      </div>

      {job ? (
        <div className="glass-card space-y-3 rounded-xl p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#94A3B8]">
              Client-Side ATS Match
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                score >= 65 ? 'pill-verified' : 'pill-trap'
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

          {/* Instant JD Skill Highlighting */}
          {extractedSkills.length > 0 ? (
            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Detected Top JD Skills ({extractedSkills.length})
              </p>
              <div className="flex flex-wrap gap-1">
                {extractedSkills.slice(0, 12).map((skill) => {
                  const isMatched = matchedSet.has(skill.toLowerCase());
                  return (
                    <span
                      key={skill}
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                        isMatched ? 'pill-verified' : 'pill-trap'
                      }`}
                    >
                      {isMatched ? '✓ ' : '+ '}
                      {skill}
                    </span>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <div className="rounded-lg border border-[#34D399]/25 bg-[#064E3B]/25 px-2.5 py-1.5">
              <p className="inline-flex items-center gap-1 font-medium text-[#34D399]">
                <CheckCircle2 className="h-3 w-3" /> Matched
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-[#F8FAFC]">
                {matchedKeywords.length}
              </p>
            </div>
            <div className="rounded-lg border border-[#FBBF24]/25 bg-[#78350F]/25 px-2.5 py-1.5">
              <p className="inline-flex items-center gap-1 font-medium text-[#FBBF24]">
                <AlertCircle className="h-3 w-3" /> Missing
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-[#F8FAFC]">
                {missingSkills.length}
              </p>
            </div>
          </div>

          {!profile ? (
            <p className="text-[10px] text-[#FBBF24]">
              Pair your profile on /extension to highlight matched vs. missing skills.
            </p>
          ) : null}

          <button
            type="button"
            onClick={onSwitchToResume}
            className="brand-gradient-bg flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold text-white hover:brightness-110"
          >
            <FileText className="h-3.5 w-3.5" />
            1-Click Tailor &amp; Attach PDF →
          </button>
        </div>
      ) : (
        <div className="glass-card rounded-xl p-4 text-center text-xs text-[#94A3B8]">
          <Wand2 className="mx-auto mb-2 h-5 w-5 text-[#A78BFA]" />
          Click <strong className="text-[#F8FAFC]">Scan JD</strong> on any Greenhouse, Lever,
          Ashby, SmartRecruiters, Workable, Recruitee, or Workday job page.
        </div>
      )}
    </div>
  );
};
