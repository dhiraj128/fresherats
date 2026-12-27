import React, { useEffect, useState } from 'react';
import { ScanSearch, FileText, Wand2 } from 'lucide-react';
import {
  extractKeywordsFromText,
  scoreResumeAgainstJd,
  type MasterProfile,
  type TailoredResume,
} from '@fresher-ats/shared';
import type { ScannedJobInfo } from '../content/adapters/generic';
import { MatchTab } from './MatchTab';
import { ResumeTab } from './ResumeTab';
import { AutofillTab } from './AutofillTab';

type TabId = 'match' | 'resume' | 'autofill';

export const App: React.FC = () => {
  const [tab, setTab] = useState<TabId>('match');
  const [profile, setProfile] = useState<MasterProfile | null>(null);
  const [job, setJob] = useState<ScannedJobInfo | null>(null);
  const [tailored, setTailored] = useState<TailoredResume | null>(null);
  const [scanning, setScanning] = useState(false);
  const [tailoring, setTailoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matchResult, setMatchResult] = useState<{
    score: number;
    matchedKeywords: string[];
    missingSkills: string[];
    extractedSkills: string[];
  }>({ score: 0, matchedKeywords: [], missingSkills: [], extractedSkills: [] });

  useEffect(() => {
    chrome.runtime
      .sendMessage({ type: 'API_PROXY', path: '/api/profile', method: 'GET' })
      .then((resp) => {
        if (resp?.ok && resp.data?.profile) {
          setProfile(resp.data.profile as MasterProfile);
        }
      })
      .catch(() => {
        // Non-fatal while web server isn't running locally
      });
  }, []);

  const handleScan = async () => {
    setScanning(true);
    setError(null);
    try {
      const [activeTab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!activeTab?.id) {
        setError('No active browser tab found.');
        return;
      }
      const resp = await chrome.tabs.sendMessage(activeTab.id, {
        type: 'SCAN_JD',
      });
      if (resp?.ok && resp.job) {
        const scanned = resp.job as ScannedJobInfo;
        setJob(scanned);
        const jdSkills = extractKeywordsFromText(scanned.jdText);
        if (profile) {
          const scored = scoreResumeAgainstJd(profile, scanned.jdText);
          setMatchResult({
            score: scored.score,
            matchedKeywords: scored.matchedKeywords,
            missingSkills: scored.missingSkills,
            extractedSkills: scored.jdKeywords,
          });
        } else {
          setMatchResult({
            score: 0,
            matchedKeywords: [],
            missingSkills: jdSkills,
            extractedSkills: jdSkills,
          });
        }
      } else {
        setError('Open a Greenhouse, Lever, or Ashby job posting and retry.');
      }
    } catch {
      setError('Refresh the ATS tab to activate the FresherATS scanner.');
    } finally {
      setScanning(false);
    }
  };

  const handleApiTailor = async () => {
    if (!job) return;
    setTailoring(true);
    setError(null);
    try {
      const resp = await chrome.runtime.sendMessage({
        type: 'API_PROXY',
        path: '/api/tailor',
        method: 'POST',
        body: {
          companyName: job.company,
          jobTitle: job.title,
          applyUrl: job.url,
          jdText: job.jdText,
        },
      });
      if (resp?.ok && resp.data?.tailored) {
        setTailored(resp.data.tailored as TailoredResume);
      } else {
        setError(resp?.data?.error || resp?.error || 'Could not reach /api/tailor.');
      }
    } catch {
      setError('Start the FresherATS web app or reconnect on /extension.');
    } finally {
      setTailoring(false);
    }
  };

  return (
    <div className="min-h-screen p-3.5 text-[#F8FAFC]">
      {/* Header */}
      <header className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="brand-gradient-bg flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-white">
            FA
          </span>
          <div>
            <h1 className="text-sm font-bold leading-none text-[#F8FAFC]">
              FresherATS
            </h1>
            <span className="font-mono text-[9px] text-[#22D3EE]">
              SIDE PANEL CO-PILOT
            </span>
          </div>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 font-mono text-[9px] ${
            profile ? 'pill-verified' : 'pill-trap'
          }`}
        >
          {profile ? 'Profile Synced' : 'Offline Mode'}
        </span>
      </header>

      {/* 3-Tab Switcher */}
      <nav className="glass-card mb-3 grid grid-cols-3 gap-1 rounded-xl p-1">
        {(
          [
            { id: 'match', label: 'Scan', icon: <ScanSearch className="h-3.5 w-3.5" /> },
            { id: 'resume', label: 'ATS PDF', icon: <FileText className="h-3.5 w-3.5" /> },
            { id: 'autofill', label: 'Autofill', icon: <Wand2 className="h-3.5 w-3.5" /> },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
              tab === item.id
                ? 'bg-[rgba(99,102,241,0.22)] text-[#F8FAFC] ring-1 ring-[rgba(99,102,241,0.45)]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>

      {error ? (
        <div className="pill-trap mb-3 rounded-lg px-3 py-2 text-[11px]">{error}</div>
      ) : null}

      {tab === 'match' ? (
        <MatchTab
          profile={profile}
          job={job}
          score={matchResult.score}
          matchedKeywords={matchResult.matchedKeywords}
          missingSkills={matchResult.missingSkills}
          extractedSkills={matchResult.extractedSkills}
          scanning={scanning}
          onScan={() => void handleScan()}
          onSwitchToResume={() => setTab('resume')}
        />
      ) : null}

      {tab === 'resume' ? (
        <ResumeTab
          profile={profile}
          job={job}
          tailored={tailored}
          setTailored={setTailored}
          onApiTailor={handleApiTailor}
          tailoring={tailoring}
        />
      ) : null}

      {tab === 'autofill' ? (
        <AutofillTab profile={profile} job={job} tailored={tailored} />
      ) : null}
    </div>
  );
};
