import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { pdf } from '@react-pdf/renderer';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import {
  AtsResumePdf,
  evaluateAtsReadiness,
  extractKeywordsFromText,
  scoreResumeAgainstJd,
  type MasterProfile,
  type TailoredResume,
} from '@fresher-ats/shared';
import type { ScannedJobInfo } from '../content/adapters/generic';

const PROD_CONNECT_URL = 'https://fresherats-f3ee.vercel.app/extension?autosync=1';

interface StoredAuthSession {
  apiBaseUrl?: string;
  accessToken?: string | null;
  userId?: string;
  userEmail?: string;
  masterProfile?: MasterProfile | null;
  syncedAt?: string;
}

type StepStatus = 'idle' | 'active' | 'done' | 'warn' | 'error';

interface PipelineStep {
  id: 'tailor' | 'attach' | 'autofill' | 'save';
  label: string;
  status: StepStatus;
  detail?: string;
}

const INITIAL_STEPS: PipelineStep[] = [
  { id: 'tailor', label: '1. Generating 1-Page ATS PDF', status: 'idle' },
  { id: 'attach', label: '2. Attaching PDF to Resume Input', status: 'idle' },
  { id: 'autofill', label: '3. Autofilling All Form Fields', status: 'idle' },
  { id: 'save', label: '4. Saving to Applications', status: 'idle' },
];

export const App: React.FC = () => {
  const [auth, setAuth] = useState<StoredAuthSession | null>(null);
  const [profile, setProfile] = useState<MasterProfile | null>(null);
  const [job, setJob] = useState<ScannedJobInfo | null>(null);
  const [tailored, setTailored] = useState<TailoredResume | null>(null);
  const [scanning, setScanning] = useState(false);
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [steps, setSteps] = useState<PipelineStep[]>(INITIAL_STEPS);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);

  // Collapsible Open Questions helper
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const [selectedQuestion, setSelectedQuestion] = useState('');
  const [draftAnswer, setDraftAnswer] = useState('');
  const [drafting, setDrafting] = useState(false);

  const isSynced = Boolean(
    profile && (profile.basics?.fullName?.trim() || auth?.accessToken || auth?.userEmail)
  );

  // Load persisted session + profile from chrome.storage.local immediately
  const loadStoredAuth = useCallback(async () => {
    try {
      const data = await chrome.storage.local.get(['fresherAtsAuth']);
      const stored = (data.fresherAtsAuth as StoredAuthSession | undefined) ?? null;
      setAuth(stored);
      if (stored?.masterProfile) {
        setProfile(stored.masterProfile);
      }

      // Opportunistically refresh profile from live API if token is stored
      if (stored?.accessToken) {
        const resp = await chrome.runtime.sendMessage({
          type: 'API_PROXY',
          path: '/api/profile',
          method: 'GET',
        });
        if (resp?.ok && resp.data?.profile) {
          setProfile(resp.data.profile as MasterProfile);
        }
      }
    } catch {
      // Storage unavailable during non-extension preview
    }
  }, []);

  // Automatically scan active tab (and reuse cached JD on Workday multi-step flows)
  const scanActiveTab = useCallback(async () => {
    setScanning(true);
    try {
      const [activeTab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!activeTab?.id) return;

      const resp = await chrome.tabs.sendMessage(activeTab.id, {
        type: 'SCAN_JD',
      });
      if (resp?.ok && resp.job) {
        const scanned = resp.job as ScannedJobInfo;
        setJob(scanned);
        if (scanned.detectedQuestions?.length) {
          setSelectedQuestion((prev) => prev || scanned.detectedQuestions[0]);
        }
      }
    } catch {
      // Tab may be chrome:// or need refresh
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    void loadStoredAuth();
    void scanActiveTab();

    // React instantly when /extension?autosync=1 saves session & profile to chrome.storage.local
    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area !== 'local') return;
      if (changes.fresherAtsAuth?.newValue) {
        const next = changes.fresherAtsAuth.newValue as StoredAuthSession;
        setAuth(next);
        if (next.masterProfile) {
          setProfile(next.masterProfile);
        }
        setBanner({ kind: 'ok', text: 'Profile synced cleanly from FresherATS.' });
      }
    };

    // Auto re-scan when switching tabs or advancing Workday wizard steps
    const onTabActivated = () => {
      void scanActiveTab();
    };
    const onTabUpdated = (
      _tabId: number,
      changeInfo: { status?: string; url?: string }
    ) => {
      if (changeInfo.status === 'complete' || changeInfo.url) {
        void scanActiveTab();
      }
    };

    chrome.storage.onChanged.addListener(onStorageChange);
    chrome.tabs.onActivated.addListener(onTabActivated);
    chrome.tabs.onUpdated.addListener(onTabUpdated);

    return () => {
      chrome.storage.onChanged.removeListener(onStorageChange);
      chrome.tabs.onActivated.removeListener(onTabActivated);
      chrome.tabs.onUpdated.removeListener(onTabUpdated);
    };
  }, [loadStoredAuth, scanActiveTab]);

  // Instant deterministic match computation against active/cached JD
  const match = useMemo(() => {
    if (!job?.jdText) {
      return { score: 0, matchedKeywords: [] as string[], missingSkills: [] as string[], jdKeywords: [] as string[] };
    }
    if (!profile) {
      const kws = extractKeywordsFromText(job.jdText);
      return { score: 0, matchedKeywords: [], missingSkills: kws, jdKeywords: kws };
    }
    return scoreResumeAgainstJd(profile, job.jdText);
  }, [profile, job]);

  const readiness = useMemo(() => {
    if (!profile || !tailored) return null;
    return evaluateAtsReadiness({
      profile,
      tailored,
      jdTitle: job?.title ?? '',
      jdText: job?.jdText ?? '',
    });
  }, [profile, tailored, job]);

  const updateStep = (
    id: PipelineStep['id'],
    status: StepStatus,
    detail?: string
  ) => {
    setSteps((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status, detail } : s))
    );
  };

  const handleOpenConnectSync = () => {
    const base = auth?.apiBaseUrl?.includes('localhost')
      ? `${auth.apiBaseUrl}/extension?autosync=1`
      : PROD_CONNECT_URL;
    void chrome.tabs.create({ url: base });
  };

  const compilePdfBlob = async (
    activeProfile: MasterProfile,
    activeTailored: TailoredResume
  ): Promise<{ blob: Blob; fileName: string }> => {
    const blob = await pdf(
      <AtsResumePdf
        profile={activeProfile}
        tailored={activeTailored}
        targetRoleTitle={activeTailored.targetRoleTitle || job?.title}
      />
    ).toBlob();
    const safeName = `${(activeProfile.basics.fullName || 'Resume').replace(/\s+/g, '_')}_${(
      job?.company || 'ATS'
    ).replace(/\s+/g, '_')}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_');
    return { blob, fileName: safeName };
  };

  const handleOneClickPipeline = async () => {
    if (!isSynced || !profile) {
      handleOpenConnectSync();
      return;
    }
    if (!job?.jdText) {
      setBanner({
        kind: 'warn',
        text: 'No job description detected yet. Open a job posting page first so I can cache its JD.',
      });
      return;
    }

    setRunningPipeline(true);
    setBanner(null);
    setSteps(INITIAL_STEPS);

    try {
      // STEP 1: Tailor & generate 1-page ATS PDF
      updateStep('tailor', 'active', 'Running zero-hallucination AI alignment...');
      const tailorResp = await chrome.runtime.sendMessage({
        type: 'API_PROXY',
        path: '/api/tailor',
        method: 'POST',
        body: {
          companyName: job.company,
          jobTitle: job.title,
          applyUrl: job.url,
          jdText: job.jdText,
          extractedSkills: match.jdKeywords,
        },
      });

      if (!tailorResp?.ok || !tailorResp.data?.tailored) {
        const msg =
          tailorResp?.data?.error ||
          tailorResp?.error ||
          'Could not reach FresherATS API.';
        updateStep('tailor', 'error', msg);
        setBanner({ kind: 'warn', text: msg });
        return;
      }

      const activeTailored = tailorResp.data.tailored as TailoredResume;
      const applicationId = tailorResp.data.applicationId as string | null;
      setTailored(activeTailored);

      const { blob, fileName } = await compilePdfBlob(profile, activeTailored);
      updateStep(
        'tailor',
        'done',
        `${fileName} (${activeTailored.atsScoreBefore}% → ${activeTailored.atsScoreAfter}%)`
      );

      // STEP 2: Attach PDF to Resume Input via DataTransfer
      updateStep('attach', 'active', 'Injecting PDF into file upload field...');
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTab?.id) {
        const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
        try {
          const attachResp = await chrome.tabs.sendMessage(activeTab.id, {
            type: 'ATTACH_RESUME_PDF',
            bytes,
            fileName,
          });
          if (attachResp?.ok) {
            updateStep('attach', 'done', `Attached ${fileName}`);
          } else {
            updateStep(
              'attach',
              'warn',
              'Upload input not on this step — use Download PDF below.'
            );
          }
        } catch {
          updateStep(
            'attach',
            'warn',
            'Reload ATS tab or use Download PDF fallback.'
          );
        }
      }

      // STEP 3: Autofill All Form Fields
      updateStep('autofill', 'active', 'Filling fields with India defaults...');
      if (activeTab?.id && !job.isAuthGate) {
        try {
          const fillResp = await chrome.tabs.sendMessage(activeTab.id, {
            type: 'AUTOFILL_FIELDS',
            profile,
          });
          if (fillResp?.ok && fillResp.filledCount > 0) {
            updateStep(
              'autofill',
              'done',
              `Filled ${fillResp.filledCount} fields (${fillResp.adapter})`
            );
          } else {
            updateStep(
              'autofill',
              'warn',
              'No empty form inputs detected on this step yet.'
            );
          }
        } catch {
          updateStep('autofill', 'warn', 'Refresh tab to enable autofill.');
        }
      } else {
        updateStep(
          'autofill',
          'warn',
          'Sign in to company portal first — autofill unlocks next.'
        );
      }

      // STEP 4: Confirm Saved in Applications Vault
      updateStep('save', 'active', 'Verifying Application Vault entry...');
      if (applicationId) {
        updateStep('save', 'done', 'Saved to Application Vault');
      } else {
        updateStep('save', 'done', 'Tailored snapshot logged');
      }

      setBanner({
        kind: 'ok',
        text: '1-Click Co-Pilot complete! Review fields on the page before submitting.',
      });
    } catch (err) {
      setBanner({
        kind: 'warn',
        text: err instanceof Error ? err.message : 'Pipeline failed.',
      });
    } finally {
      setRunningPipeline(false);
    }
  };

  const handleDownloadFallback = async () => {
    if (!profile) {
      handleOpenConnectSync();
      return;
    }
    setDownloading(true);
    setBanner(null);
    try {
      const activeTailored: TailoredResume = tailored ?? {
        targetRoleTitle: job?.title || profile.basics.targetRole || 'Software Engineer',
        atsScoreBefore: match.score,
        atsScoreAfter: match.score,
        matchedKeywords: match.matchedKeywords,
        missingSkills: match.missingSkills,
        summary: `${profile.education[0]?.degree || 'Computer Science graduate'} targeting ${
          job?.title || profile.basics.targetRole || 'Software Engineer'
        } roles with strengths in ${match.matchedKeywords.slice(0, 5).join(', ') || 'software engineering'}.`,
        selectedExperience: profile.experience.slice(0, 3),
        selectedProjects: profile.projects.slice(0, 3),
        prioritizedSkills: profile.skills,
        coldEmailDraft: '',
      };
      const { blob, fileName } = await compilePdfBlob(profile, activeTailored);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setBanner({ kind: 'ok', text: `Downloaded ${fileName}.` });
    } catch (err) {
      setBanner({
        kind: 'warn',
        text: err instanceof Error ? err.message : 'PDF download failed.',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleDraftAndInsert = async () => {
    if (!selectedQuestion.trim()) return;
    setDrafting(true);
    setBanner(null);
    try {
      const resp = await chrome.runtime.sendMessage({
        type: 'API_PROXY',
        path: '/api/answer-question',
        method: 'POST',
        body: {
          question: selectedQuestion,
          jdText: job?.jdText ?? '',
          companyName: job?.company ?? '',
        },
      });
      if (!resp?.ok || !resp.data?.answer) {
        setBanner({
          kind: 'warn',
          text: resp?.data?.error || resp?.error || 'Could not draft grounded answer.',
        });
        return;
      }
      const text = resp.data.answer as string;
      setDraftAnswer(text);

      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTab?.id) {
        const ins = await chrome.tabs.sendMessage(activeTab.id, {
          type: 'INSERT_ANSWER',
          question: selectedQuestion,
          answer: text,
        });
        setBanner({
          kind: 'ok',
          text: ins?.ok
            ? 'Drafted & inserted grounded answer into textarea.'
            : 'Draft ready — copy below and paste into the question field.',
        });
      }
    } catch {
      setBanner({
        kind: 'warn',
        text: 'Could not reach FresherATS API. Re-sync your profile.',
      });
    } finally {
      setDrafting(false);
    }
  };

  const showProgress = steps.some((s) => s.status !== 'idle');

  return (
    <div className="min-h-screen space-y-3 p-3.5 text-[#F8FAFC]">
      {/* Unified Header: Brand + Synced/Connect Pill + Detected Role & Company */}
      <header className="glass-card rounded-xl p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="brand-gradient-bg flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white">
              FA
            </span>
            <div className="min-w-0">
              <h1 className="text-sm font-bold leading-none text-[#F8FAFC]">
                FresherATS
              </h1>
              <span className="font-mono text-[9px] text-[#22D3EE]">
                1-CLICK CO-PILOT
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void scanActiveTab()}
              disabled={scanning}
              title="Re-scan active tab"
              className="flex h-6 w-6 items-center justify-center rounded-full border border-[rgba(255,255,255,0.1)] text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              <RefreshCw className={`h-3 w-3 ${scanning ? 'animate-spin' : ''}`} />
            </button>
            {isSynced ? (
              <span className="pill-verified inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                Synced
              </span>
            ) : (
              <button
                type="button"
                onClick={handleOpenConnectSync}
                className="pill-trap inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] hover:brightness-110"
              >
                <Link2 className="h-2.5 w-2.5" />
                Connect
              </button>
            )}
          </div>
        </div>

        <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.65)] px-2.5 py-2">
          <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#F8FAFC]">
              {job?.title || 'Open any supported ATS job posting'}
            </p>
            <p className="truncate text-[10px] text-[#94A3B8]">
              {job
                ? `${job.company} • ${job.atsType.toUpperCase()}${job.fromCache ? ' • cached JD' : ''}`
                : 'Greenhouse • Lever • Ashby • SmartRecruiters • Workable • Recruitee • Workday'}
            </p>
          </div>
        </div>
      </header>

      {/* Direct 1-Click Connect CTA when not synced */}
      {!isSynced ? (
        <div className="glass-card space-y-2 rounded-xl border border-[#FBBF24]/35 p-3">
          <p className="text-[11px] leading-snug text-[#FDE68A]">
            Connect your FresherATS account once to sync your Master Profile and unlock
            1-click tailoring &amp; autofill.
          </p>
          <button
            type="button"
            onClick={handleOpenConnectSync}
            className="brand-gradient-bg flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold text-white hover:brightness-110"
          >
            <Link2 className="h-3.5 w-3.5" />
            Connect &amp; Sync Profile
            <ExternalLink className="h-3 w-3 opacity-80" />
          </button>
        </div>
      ) : null}

      {/* Workday / Portal Create Account / Sign In Helper Banner */}
      {job?.isAuthGate ? (
        <div className="flex items-start gap-2 rounded-xl border border-[#22D3EE]/35 bg-[#06B6D4]/15 px-3 py-2.5 text-[11px] text-[#67E8F9]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Sign in to this company portal first — Autofill will unlock automatically on
            the next step.
          </span>
        </div>
      ) : null}

      {banner ? (
        <div
          className={`rounded-lg px-3 py-2 text-[11px] ${
            banner.kind === 'ok' ? 'pill-verified' : 'pill-trap'
          }`}
        >
          {banner.text}
        </div>
      ) : null}

      {/* Auto-Scan Match Card (Automatic on load — no manual Scan button) */}
      <section className="glass-card space-y-2.5 rounded-xl p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#F8FAFC]">ATS Skill Match</span>
          <span
            className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
              match.score >= 65 ? 'pill-verified' : 'pill-trap'
            }`}
          >
            {match.score}%
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#090B14]">
          <div
            className="brand-gradient-bg h-full rounded-full transition-all duration-300"
            style={{ width: `${match.score}%` }}
          />
        </div>

        {match.matchedKeywords.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {match.matchedKeywords.slice(0, 8).map((kw) => (
              <span key={kw} className="pill-verified rounded px-1.5 py-0.5 font-mono text-[10px]">
                ✓ {kw}
              </span>
            ))}
          </div>
        ) : null}

        {match.missingSkills.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {match.missingSkills.slice(0, 6).map((kw) => (
              <span key={kw} className="pill-trap rounded px-1.5 py-0.5 font-mono text-[10px]">
                + {kw}
              </span>
            ))}
          </div>
        ) : null}

        {!job?.jdText ? (
          <p className="text-[10px] text-[#64748B]">
            Scanning automatically as soon as you open a job description page.
          </p>
        ) : null}

        {readiness ? (
          <div className="flex items-center justify-between border-t border-[rgba(255,255,255,0.08)] pt-2 text-[10px] text-[#94A3B8]">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-[#34D399]" />
              1-Page Vector PDF Ready
            </span>
            <span className="font-mono text-[#34D399]">
              {readiness.overallPassCount}/{readiness.totalChecks} PASS
            </span>
          </div>
        ) : null}
      </section>

      {/* Primary Master CTA: 1-Click Tailor & Autofill */}
      <button
        type="button"
        onClick={() => void handleOneClickPipeline()}
        disabled={runningPipeline || !job?.jdText}
        className="brand-gradient-bg flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white shadow-[0_8px_24px_-6px_rgba(79,70,229,0.75)] transition-all hover:brightness-110 disabled:opacity-50"
      >
        {runningPipeline ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Zap className="h-4 w-4" />
        )}
        {runningPipeline ? 'Running 1-Click Pipeline...' : '1-Click Tailor & Autofill'}
      </button>

      {/* Live Progress Steps */}
      {showProgress ? (
        <section className="glass-card space-y-2 rounded-xl p-3">
          {steps.map((s) => (
            <div key={s.id} className="flex items-start gap-2 text-[11px]">
              {s.status === 'active' ? (
                <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-[#22D3EE]" />
              ) : s.status === 'done' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#34D399]" />
              ) : s.status === 'warn' || s.status === 'error' ? (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FBBF24]" />
              ) : (
                <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full border border-[#64748B]" />
              )}
              <div className="min-w-0">
                <p
                  className={
                    s.status === 'done'
                      ? 'font-medium text-[#34D399]'
                      : s.status === 'active'
                        ? 'font-medium text-[#F8FAFC]'
                        : s.status === 'warn' || s.status === 'error'
                          ? 'font-medium text-[#FBBF24]'
                          : 'text-[#64748B]'
                  }
                >
                  {s.label}
                </p>
                {s.detail ? (
                  <p className="truncate text-[10px] text-[#94A3B8]">{s.detail}</p>
                ) : null}
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {/* Secondary Compact Action: Download PDF */}
      <button
        type="button"
        onClick={() => void handleDownloadFallback()}
        disabled={downloading || !profile}
        className="glass-card flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium text-[#F8FAFC] hover:border-[rgba(99,102,241,0.45)] disabled:opacity-50"
      >
        {downloading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#22D3EE]" />
        ) : (
          <Download className="h-3.5 w-3.5 text-[#22D3EE]" />
        )}
        Download PDF
      </button>

      {/* Collapsible Auto-Fill Open Questions Section */}
      <section className="glass-card overflow-hidden rounded-xl">
        <button
          type="button"
          onClick={() => setQuestionsOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-[#F8FAFC] hover:bg-white/[0.03]"
        >
          <span className="inline-flex items-center gap-1.5">
            <MessageSquareText className="h-3.5 w-3.5 text-[#A78BFA]" />
            Auto-Fill Open Questions
            {job?.detectedQuestions?.length ? (
              <span className="rounded-full bg-[rgba(167,139,250,0.2)] px-1.5 py-0.5 font-mono text-[9px] text-[#A78BFA]">
                {job.detectedQuestions.length}
              </span>
            ) : null}
          </span>
          {questionsOpen ? (
            <ChevronUp className="h-3.5 w-3.5 text-[#94A3B8]" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-[#94A3B8]" />
          )}
        </button>

        {questionsOpen ? (
          <div className="space-y-2 border-t border-[rgba(255,255,255,0.08)] p-3">
            {job?.detectedQuestions?.length ? (
              <select
                value={selectedQuestion}
                onChange={(e) => setSelectedQuestion(e.target.value)}
                className="dark-input w-full rounded-lg px-2 py-1.5 text-[11px]"
              >
                {job.detectedQuestions.map((q, idx) => (
                  <option key={idx} value={q} className="bg-[#090B14]">
                    {q.slice(0, 80)}
                  </option>
                ))}
              </select>
            ) : null}
            <input
              value={selectedQuestion}
              onChange={(e) => setSelectedQuestion(e.target.value)}
              placeholder="Why do you want to join this company?"
              className="dark-input w-full rounded-lg px-2.5 py-2 text-[11px]"
            />
            <button
              type="button"
              onClick={() => void handleDraftAndInsert()}
              disabled={drafting || !selectedQuestion.trim() || !isSynced}
              className="brand-gradient-bg flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
            >
              {drafting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Draft &amp; Insert Answer
            </button>
            {draftAnswer ? (
              <div className="space-y-1.5">
                <textarea
                  rows={4}
                  value={draftAnswer}
                  onChange={(e) => setDraftAnswer(e.target.value)}
                  className="dark-input w-full rounded-lg p-2 text-[11px] leading-relaxed"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const [activeTab] = await chrome.tabs.query({
                      active: true,
                      currentWindow: true,
                    });
                    if (activeTab?.id) {
                      await chrome.tabs.sendMessage(activeTab.id, {
                        type: 'INSERT_ANSWER',
                        question: selectedQuestion,
                        answer: draftAnswer,
                      });
                      setBanner({ kind: 'ok', text: 'Answer re-inserted into textarea.' });
                    }
                  }}
                  className="pill-verified flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-semibold"
                >
                  <CornerDownLeft className="h-3 w-3" /> Re-insert into Textarea
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
};
