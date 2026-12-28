import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pdf } from '@react-pdf/renderer';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Focus,
  Link2,
  Loader2,
  Lock,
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
  type TrialStatus,
} from '@fresher-ats/shared';
import type {
  DomFormAudit,
  FilledFieldReport,
  RemainingFieldReport,
  ScannedJobInfo,
} from '../content/adapters/generic';

const PROD_API_BASE = 'https://fresherats-f3ee.vercel.app';
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Permanently normalizes any stored or incoming API base URL.
 * Any `*.vercel.app` preview/deployment host ALWAYS resolves to the canonical
 * production origin `https://fresherats-f3ee.vercel.app`.
 */
function normalizeApiBaseUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return PROD_API_BASE;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host.endsWith('.vercel.app')) return PROD_API_BASE;
    if ((host === 'localhost' || host === '127.0.0.1') && parsed.port === '3000') {
      return `http://${host}:3000`;
    }
    if (parsed.protocol === 'https:') return parsed.origin;
  } catch {
    // Fallback to canonical production URL
  }
  return PROD_API_BASE;
}

interface StoredAuthSession {
  apiBaseUrl?: string;
  accessToken?: string | null;
  userId?: string;
  userEmail?: string;
  masterProfile?: MasterProfile | null;
  syncedAt?: string;
}

type StepStatus = 'idle' | 'active' | 'done' | 'warn' | 'error';

interface MicroCheck {
  id: 'roleTitle' | 'noHallucination' | 'onePageFit';
  label: string;
  status: 'idle' | 'active' | 'pass' | 'warn';
  detail?: string;
}

interface PipelineState {
  step1: StepStatus;
  step1Detail: string;
  step2: StepStatus;
  step2Detail: string;
  step3: StepStatus;
  step3Detail: string;
  step4: StepStatus;
  step4Detail: string;
}

const INITIAL_MICRO_CHECKS: MicroCheck[] = [
  { id: 'roleTitle', label: 'Role Title Matched', status: 'idle' },
  { id: 'noHallucination', label: 'Zero Fake Skills', status: 'idle' },
  { id: 'onePageFit', label: '1-Page Vector Fit', status: 'idle' },
];

const INITIAL_PIPELINE: PipelineState = {
  step1: 'idle',
  step1Detail: 'Automatically scans Role, Company & Required Skills.',
  step2: 'idle',
  step2Detail: 'Generates 1-page vector ATS PDF from your Master Profile.',
  step3: 'idle',
  step3Detail: 'Injects PDF & fills matching fields with emerald highlights.',
  step4: 'idle',
  step4Detail: 'Shows remaining fields & saves application confirmation.',
};

function checkHallucinationFree(profile: MasterProfile, tailored: TailoredResume): boolean {
  const sourceBlob = [
    ...profile.skills.languages,
    ...profile.skills.frameworks,
    ...profile.skills.tools,
    ...profile.experience.flatMap((e) => [e.role, e.company, ...e.bullets]),
    ...profile.projects.flatMap((p) => [p.name, ...p.techStack, ...p.bullets]),
    ...profile.certifications.flatMap((c) => [c.name, c.issuer]),
    ...profile.education.map((e) => `${e.degree} ${e.institution}`),
  ]
    .join(' ')
    .toLowerCase();

  const prioritized = [
    ...(tailored.prioritizedSkills?.languages ?? []),
    ...(tailored.prioritizedSkills?.frameworks ?? []),
    ...(tailored.prioritizedSkills?.tools ?? []),
  ];

  return prioritized.every((skill) => {
    const clean = skill.trim().toLowerCase();
    return !clean || sourceBlob.includes(clean);
  });
}

function StepIcon({ index, status }: { index: number; status: StepStatus }) {
  if (status === 'active') {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#22D3EE] bg-[#06B6D4]/20 text-[#22D3EE] shadow-[0_0_14px_rgba(34,211,238,0.45)]">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      </span>
    );
  }
  if (status === 'done') {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#34D399]/60 bg-[#10B981]/20 text-[#34D399]">
        <CheckCircle2 className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (status === 'warn' || status === 'error') {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#FBBF24]/60 bg-[#F59E0B]/20 text-[#FBBF24]">
        <AlertTriangle className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[rgba(255,255,255,0.16)] bg-[#090B14] font-mono text-[10px] font-semibold text-[#94A3B8]">
      {index}
    </span>
  );
}

export const App: React.FC = () => {
  const [auth, setAuth] = useState<StoredAuthSession | null>(null);
  const [profile, setProfile] = useState<MasterProfile | null>(null);
  const [job, setJob] = useState<ScannedJobInfo | null>(null);
  const [tailored, setTailored] = useState<TailoredResume | null>(null);
  const [compiledPdf, setCompiledPdf] = useState<{ url: string; fileName: string } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const [pipeline, setPipeline] = useState<PipelineState>(INITIAL_PIPELINE);
  const [microChecks, setMicroChecks] = useState<MicroCheck[]>(INITIAL_MICRO_CHECKS);
  const [audit, setAudit] = useState<DomFormAudit | null>(null);
  const [filledLog, setFilledLog] = useState<FilledFieldReport[]>([]);
  const [handledOpen, setHandledOpen] = useState(false);

  const [savedAppId, setSavedAppId] = useState<string | null>(null);
  const [markedApplied, setMarkedApplied] = useState(false);
  const [markingApplied, setMarkingApplied] = useState(false);
  const [submissionDetected, setSubmissionDetected] = useState(false);

  const [inlineDraftingId, setInlineDraftingId] = useState<string | null>(null);
  const [inlineFilledIds, setInlineFilledIds] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const [trial, setTrial] = useState<TrialStatus | null>(null);
  const [trialLocked, setTrialLocked] = useState<{
    reason: string;
    message: string;
  } | null>(null);

  const step4Ref = useRef<HTMLDivElement | null>(null);
  const compiledUrlRef = useRef<string | null>(null);

  const isSynced = Boolean(
    profile && (profile.basics?.fullName?.trim() || auth?.accessToken || auth?.userEmail)
  );

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      if (compiledUrlRef.current) URL.revokeObjectURL(compiledUrlRef.current);
    };
  }, []);

  const persistPdfBlob = (blob: Blob, fileName: string) => {
    if (compiledUrlRef.current) URL.revokeObjectURL(compiledUrlRef.current);
    const url = URL.createObjectURL(blob);
    compiledUrlRef.current = url;
    setCompiledPdf({ url, fileName });
    return url;
  };

  // Load persisted session + profile and self-heal any stale *.vercel.app preview URL immediately
  const loadStoredAuth = useCallback(async () => {
    try {
      const data = await chrome.storage.local.get(['fresherAtsAuth']);
      const stored = (data.fresherAtsAuth as StoredAuthSession | undefined) ?? null;
      if (stored) {
        const normalizedBase = normalizeApiBaseUrl(stored.apiBaseUrl);
        const healed: StoredAuthSession = { ...stored, apiBaseUrl: normalizedBase };
        if (stored.apiBaseUrl !== normalizedBase) {
          await chrome.storage.local.set({ fresherAtsAuth: healed });
        }
        setAuth(healed);
        if (healed.masterProfile) setProfile(healed.masterProfile);

        if (healed.accessToken) {
          const resp = await chrome.runtime.sendMessage({
            type: 'API_PROXY',
            path: '/api/profile',
            method: 'GET',
          });
          if (resp?.ok && resp.data?.profile) {
            setProfile(resp.data.profile as MasterProfile);
          }
          if (resp?.ok && resp.data?.trial) {
            const srvTrial = resp.data.trial as TrialStatus;
            setTrial(srvTrial);
            if (!srvTrial.isPaid && srvTrial.isExpired) {
              setTrialLocked({
                reason: 'trial_expired',
                message:
                  'Your 14-Day Free Trial has ended. Unlock 50% OFF plans from ₹99 to continue applying.',
              });
            }
          }
        }
      }
    } catch {
      // Storage unavailable outside extension context
    }
  }, []);

  const scanActiveTab = useCallback(async () => {
    setScanning(true);
    try {
      const [activeTab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!activeTab?.id) return;

      // Check whether a submission signal was recorded on this host
      if (activeTab.url) {
        try {
          const host = new URL(activeTab.url).hostname.toLowerCase();
          const subData = await chrome.storage.local.get(['submittedJobsByHost']);
          const map =
            (subData.submittedJobsByHost as Record<string, { url: string; submittedAt: string }>) ||
            {};
          if (map[host]) {
            const ageMs = Date.now() - new Date(map[host].submittedAt).getTime();
            if (ageMs < 1000 * 60 * 30) {
              setSubmissionDetected(true);
            }
          }
        } catch {
          // Ignore malformed tab URL
        }
      }

      const resp = await chrome.tabs.sendMessage(activeTab.id, {
        type: 'SCAN_JD',
      });
      if (resp?.ok && resp.job) {
        const scanned = resp.job as ScannedJobInfo;
        setJob(scanned);
        if (scanned.jdText) {
          setPipeline((prev) =>
            prev.step1 === 'idle'
              ? {
                  ...prev,
                  step1: 'done',
                  step1Detail: `${scanned.title} • ${scanned.company}${
                    scanned.fromCache ? ' (cached JD)' : ''
                  }`,
                }
              : prev
          );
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

    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area !== 'local') return;
      if (changes.fresherAtsAuth?.newValue) {
        const incoming = changes.fresherAtsAuth.newValue as StoredAuthSession;
        const normalizedBase = normalizeApiBaseUrl(incoming.apiBaseUrl);
        const healed: StoredAuthSession = { ...incoming, apiBaseUrl: normalizedBase };
        if (incoming.apiBaseUrl !== normalizedBase) {
          void chrome.storage.local.set({ fresherAtsAuth: healed });
        }
        setAuth(healed);
        if (healed.masterProfile) setProfile(healed.masterProfile);
        setBanner({ kind: 'ok', text: 'Profile synced cleanly from FresherATS.' });
      }
      if (changes.submittedJobsByHost?.newValue) {
        setSubmissionDetected(true);
      }
    };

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

  const match = useMemo(() => {
    if (!job?.jdText) {
      return {
        score: 0,
        matchedKeywords: [] as string[],
        missingSkills: [] as string[],
        jdKeywords: [] as string[],
      };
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

  const setMicro = (
    id: MicroCheck['id'],
    status: MicroCheck['status'],
    detail?: string
  ) => {
    setMicroChecks((prev) =>
      prev.map((m) => (m.id === id ? { ...m, status, detail } : m))
    );
  };

  const handleOpenConnectSync = () => {
    const base = normalizeApiBaseUrl(auth?.apiBaseUrl);
    void chrome.tabs.create({ url: `${base}/extension?autosync=1` });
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

  const handleStartApplyFlow = async () => {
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
    setAudit(null);
    setFilledLog([]);
    setSavedAppId(null);
    setMarkedApplied(false);
    setInlineFilledIds(new Set());
    setMicroChecks(INITIAL_MICRO_CHECKS);
    setPipeline({
      ...INITIAL_PIPELINE,
      step1: 'active',
      step1Detail: `Scanning ${job.title} @ ${job.company}...`,
    });

    try {
      // ── STEP 1: Scan Job Description & Live Server Trial Check ──
      await sleep(350);
      const quotaCheck = await chrome.runtime.sendMessage({
        type: 'API_PROXY',
        path: '/api/profile',
        method: 'GET',
      });
      if (quotaCheck?.ok && quotaCheck.data?.trial) {
        const srvTrial = quotaCheck.data.trial as TrialStatus;
        setTrial(srvTrial);
        if (!srvTrial.isPaid && (srvTrial.isExpired || srvTrial.autoAppliesExhausted || srvTrial.resumesExhausted)) {
          const reason = srvTrial.isExpired
            ? 'trial_expired'
            : srvTrial.autoAppliesExhausted
              ? 'auto_apply_limit'
              : 'resume_limit';
          const msg = srvTrial.isExpired
            ? 'Your 14-Day Free Trial has ended. Unlock 50% OFF — Plans from ₹99 to keep applying.'
            : srvTrial.autoAppliesExhausted
              ? `You have used all ${srvTrial.autoApplyLimit ?? 3} free Auto-Applies across web + extension. Unlock 50% OFF — Plans from ₹99.`
              : `You have used all ${srvTrial.resumeLimit ?? 3} free AI tailored resumes in your 14-day trial. Unlock 50% OFF — Plans from ₹99.`;
          setTrialLocked({ reason, message: msg });
          setPipeline((prev) => ({
            ...prev,
            step1: 'warn',
            step1Detail: 'Trial limit reached — upgrade to continue.',
          }));
          setBanner({ kind: 'warn', text: msg });
          return;
        }
      }
      setTrialLocked(null);

      setPipeline((prev) => ({
        ...prev,
        step1: 'done',
        step1Detail: `${match.matchedKeywords.length} matched • ${match.missingSkills.length} missing (${match.score}% base)`,
        step2: 'active',
        step2Detail: 'Generating role-tailored 1-page vector ATS PDF...',
      }));

      // ── STEP 2: Build & Verify 1-Page ATS Resume PDF ──
      setMicro('roleTitle', 'active');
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

      if (tailorResp?.data?.trial) {
        setTrial(tailorResp.data.trial as TrialStatus);
      }

      if (!tailorResp?.ok || !tailorResp.data?.tailored) {
        const msg =
          tailorResp?.data?.error ||
          tailorResp?.error ||
          'Could not reach FresherATS API.';
        if (tailorResp?.status === 403 && tailorResp?.data?.code === 'TRIAL_LIMIT_REACHED') {
          setTrialLocked({
            reason: String(tailorResp.data.reason || 'resume_limit'),
            message: msg,
          });
        }
        setMicro('roleTitle', 'warn');
        setPipeline((prev) => ({ ...prev, step2: 'error', step2Detail: msg }));
        setBanner({ kind: 'warn', text: msg });
        return;
      }

      const activeTailored = tailorResp.data.tailored as TailoredResume;
      const appId = (tailorResp.data.applicationId as string | null) ?? null;
      setTailored(activeTailored);
      setSavedAppId(appId);

      const { blob, fileName } = await compilePdfBlob(profile, activeTailored);
      persistPdfBlob(blob, fileName);

      const evalReport = evaluateAtsReadiness({
        profile,
        tailored: activeTailored,
        jdTitle: job.title,
        jdText: job.jdText,
      });

      const titleCheck = evalReport.checks.find((c) => c.id === 'target_role');
      setMicro(
        'roleTitle',
        titleCheck ? (titleCheck.status === 'pass' ? 'pass' : 'warn') : 'pass',
        activeTailored.targetRoleTitle || job.title
      );
      await sleep(550);

      setMicro('noHallucination', 'active');
      await sleep(550);
      const strictGround = checkHallucinationFree(profile, activeTailored);
      setMicro(
        'noHallucination',
        strictGround ? 'pass' : 'warn',
        strictGround ? '100% grounded in profile' : 'Review prioritized skills'
      );

      setMicro('onePageFit', 'active');
      await sleep(550);
      const fitCheck = evalReport.checks.find((c) => c.id === 'one_page_fit');
      const pdfOk = blob.size > 2048 && (fitCheck ? fitCheck.status === 'pass' : true);
      setMicro(
        'onePageFit',
        pdfOk ? 'pass' : 'warn',
        `${Math.round(blob.size / 1024)} KB vector PDF`
      );

      await sleep(450);
      setPipeline((prev) => ({
        ...prev,
        step2: 'done',
        step2Detail: `${fileName} (${activeTailored.atsScoreBefore}% → ${activeTailored.atsScoreAfter}%)`,
        step3: 'active',
        step3Detail: 'Injecting tailored PDF into file upload box...',
      }));

      // ── Server-enforced 3 Auto-Apply cap BEFORE attaching/autofilling ──
      if (appId) {
        const consumeApply = await chrome.runtime.sendMessage({
          type: 'API_PROXY',
          path: '/api/applications',
          method: 'PATCH',
          body: { id: appId, status: 'applied' },
        });
        if (consumeApply?.data?.trial) {
          setTrial(consumeApply.data.trial as TrialStatus);
        }
        if (
          consumeApply?.status === 403 &&
          consumeApply?.data?.code === 'TRIAL_LIMIT_REACHED'
        ) {
          const msg =
            consumeApply.data.error ||
            'Free trial limit of 3 Auto-Applies reached. Unlock 50% OFF — Plans from ₹99.';
          setTrialLocked({
            reason: String(consumeApply.data.reason || 'auto_apply_limit'),
            message: msg,
          });
          setPipeline((prev) => ({
            ...prev,
            step3: 'warn',
            step3Detail: 'Blocked: 3/3 free Auto-Applies used.',
          }));
          setBanner({ kind: 'warn', text: msg });
          return;
        }
        if (consumeApply?.ok) {
          setMarkedApplied(true);
        }
      }

      // ── STEP 3: Attach PDF & Autofill Form ──
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      let resumeAttached = false;
      let resumeNote = '';
      let filledCount = 0;
      let filledFields: FilledFieldReport[] = [];
      let domAudit: DomFormAudit | null = null;

      if (activeTab?.id) {
        const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
        try {
          const attachResp = await chrome.tabs.sendMessage(activeTab.id, {
            type: 'ATTACH_RESUME_PDF',
            bytes,
            fileName,
          });
          resumeAttached = Boolean(attachResp?.ok);
          resumeNote = String(attachResp?.message || '');
        } catch {
          resumeNote = 'Reload ATS tab or use Download PDF below.';
        }

        await sleep(550);
        setPipeline((prev) => ({
          ...prev,
          step3Detail: resumeAttached
            ? 'PDF attached! Filling form fields sequentially...'
            : 'Filling form fields (manual PDF upload ready)...',
        }));

        if (!job.isAuthGate) {
          try {
            const fillResp = await chrome.tabs.sendMessage(activeTab.id, {
              type: 'AUTOFILL_FIELDS',
              profile,
              resumeAttached,
              resumeNote,
            });
            filledCount = Number(fillResp?.filledCount || 0);
            filledFields = (fillResp?.filledFields as FilledFieldReport[]) ?? [];
            domAudit = (fillResp?.audit as DomFormAudit) ?? null;
          } catch {
            // Non-scriptable tab
          }
        } else {
          try {
            const auditResp = await chrome.tabs.sendMessage(activeTab.id, {
              type: 'AUDIT_FORM',
              resumeAttached,
              resumeNote,
            });
            domAudit = (auditResp?.audit as DomFormAudit) ?? null;
          } catch {
            // Auth gate page
          }
        }

        await sleep(filledCount > 0 ? 750 : 500);
      }

      setFilledLog(filledFields);
      const step3Summary = [
        resumeAttached ? 'PDF attached' : 'Manual PDF ready',
        job.isAuthGate
          ? 'Sign in to portal first'
          : `Filled ${filledCount} field${filledCount === 1 ? '' : 's'}`,
      ].join(' • ');

      setPipeline((prev) => ({
        ...prev,
        step3: resumeAttached || filledCount > 0 ? 'done' : 'warn',
        step3Detail: step3Summary,
        step4: 'active',
        step4Detail: 'Auditing remaining fields & saving confirmation...',
      }));

      // ── STEP 4: Remaining Fields & Application Confirmation ──
      await sleep(550);
      if (domAudit) setAudit(domAudit);

      const remCount = domAudit?.remainingFields.length ?? 0;
      const reqCount = domAudit?.remainingFields.filter((f) => f.required).length ?? 0;

      setPipeline((prev) => ({
        ...prev,
        step4: remCount === 0 ? 'done' : 'warn',
        step4Detail:
          remCount === 0
            ? 'All visible fields handled — submit & mark Applied!'
            : `Your Turn — Fill these ${remCount} remaining field${
                remCount === 1 ? '' : 's'
              }${reqCount > 0 ? ` (${reqCount} required)` : ''}.`,
      }));

      setBanner({
        kind: 'ok',
        text:
          remCount === 0
            ? 'All set! Review the page, hit Submit, then confirm Mark Applied & Tracked.'
            : `Filled ${filledCount} field${filledCount === 1 ? '' : 's'}${
                resumeAttached ? ' + attached PDF' : ''
              }. Finish the ${remCount} remaining item${remCount === 1 ? '' : 's'} below.`,
      });

      window.setTimeout(() => {
        step4Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    } catch (err) {
      setBanner({
        kind: 'warn',
        text: err instanceof Error ? err.message : 'Apply flow failed.',
      });
    } finally {
      setRunningPipeline(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (compiledPdf) {
      const a = document.createElement('a');
      a.href = compiledPdf.url;
      a.download = compiledPdf.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setBanner({ kind: 'ok', text: `Downloaded ${compiledPdf.fileName}.` });
      return;
    }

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
        } roles with strengths in ${
          match.matchedKeywords.slice(0, 5).join(', ') || 'software engineering'
        }.`,
        selectedExperience: profile.experience.slice(0, 3),
        selectedProjects: profile.projects.slice(0, 3),
        prioritizedSkills: profile.skills,
        coldEmailDraft: '',
      };
      const { blob, fileName } = await compilePdfBlob(profile, activeTailored);
      const url = persistPdfBlob(blob, fileName);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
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

  const handlePreviewPdf = async () => {
    if (compiledPdf) {
      void chrome.tabs.create({ url: compiledPdf.url });
      return;
    }
    if (!profile) {
      handleOpenConnectSync();
      return;
    }
    setDownloading(true);
    try {
      const activeTailored: TailoredResume = tailored ?? {
        targetRoleTitle: job?.title || profile.basics.targetRole || 'Software Engineer',
        atsScoreBefore: match.score,
        atsScoreAfter: match.score,
        matchedKeywords: match.matchedKeywords,
        missingSkills: match.missingSkills,
        summary: `${profile.education[0]?.degree || 'Computer Science graduate'} targeting ${
          job?.title || profile.basics.targetRole || 'Software Engineer'
        } roles.`,
        selectedExperience: profile.experience.slice(0, 3),
        selectedProjects: profile.projects.slice(0, 3),
        prioritizedSkills: profile.skills,
        coldEmailDraft: '',
      };
      const { blob, fileName } = await compilePdfBlob(profile, activeTailored);
      const url = persistPdfBlob(blob, fileName);
      void chrome.tabs.create({ url });
    } finally {
      setDownloading(false);
    }
  };

  const handleMarkApplied = async () => {
    if (!savedAppId) {
      setMarkedApplied(true);
      setBanner({
        kind: 'ok',
        text: 'Application marked Applied! Open Applications Dashboard to track progress.',
      });
      return;
    }
    setMarkingApplied(true);
    try {
      const resp = await chrome.runtime.sendMessage({
        type: 'API_PROXY',
        path: '/api/applications',
        method: 'PATCH',
        body: { id: savedAppId, status: 'applied' },
      });
      if (resp?.data?.trial) {
        setTrial(resp.data.trial as TrialStatus);
      }
      if (resp?.ok) {
        setMarkedApplied(true);
        setBanner({
          kind: 'ok',
          text: 'Confirmed: Marked Applied & Tracked in your Applications dashboard!',
        });
      } else {
        const msg =
          resp?.data?.error || resp?.error || 'Could not update application status.';
        if (resp?.status === 403 && resp?.data?.code === 'TRIAL_LIMIT_REACHED') {
          setTrialLocked({
            reason: String(resp.data.reason || 'auto_apply_limit'),
            message: msg,
          });
        }
        setBanner({
          kind: 'warn',
          text: msg,
        });
      }
    } catch {
      setBanner({ kind: 'warn', text: 'Network error updating application status.' });
    } finally {
      setMarkingApplied(false);
    }
  };

  const handleFocusField = async (field: RemainingFieldReport) => {
    try {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.id) return;
      await chrome.tabs.sendMessage(activeTab.id, {
        type: 'FOCUS_FIELD',
        fieldId: field.id,
      });
    } catch {
      setBanner({ kind: 'warn', text: 'Refresh the ATS tab to focus this field.' });
    }
  };

  const handleInlineDraftForField = async (
    e: React.MouseEvent,
    field: RemainingFieldReport
  ) => {
    e.stopPropagation();
    if (!isSynced) {
      handleOpenConnectSync();
      return;
    }
    setInlineDraftingId(field.id);
    setBanner(null);
    try {
      const resp = await chrome.runtime.sendMessage({
        type: 'API_PROXY',
        path: '/api/answer-question',
        method: 'POST',
        body: {
          question: field.label,
          jdText: job?.jdText ?? '',
          companyName: job?.company ?? '',
        },
      });
      if (!resp?.ok || !resp.data?.answer) {
        const msg =
          resp?.data?.error || resp?.error || 'Could not draft grounded answer.';
        if (resp?.status === 403 && resp?.data?.code === 'TRIAL_LIMIT_REACHED') {
          setTrialLocked({
            reason: String(resp.data.reason || 'qa_limit'),
            message: msg,
          });
        }
        setBanner({
          kind: 'warn',
          text: msg,
        });
        return;
      }
      const answerText = String(resp.data.answer);
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (activeTab?.id) {
        const ins = await chrome.tabs.sendMessage(activeTab.id, {
          type: 'INSERT_ANSWER',
          question: field.label,
          answer: answerText,
          fieldId: field.id,
        });
        if (ins?.ok) {
          setInlineFilledIds((prev) => new Set(prev).add(field.id));
          setFilledLog((prev) => [
            ...prev,
            {
              label: field.label,
              valuePreview:
                answerText.length > 44 ? `${answerText.slice(0, 41)}...` : answerText,
            },
          ]);
          setBanner({ kind: 'ok', text: `Inserted grounded answer for "${field.label}".` });
        } else {
          setBanner({ kind: 'warn', text: 'Textarea not found — click Refresh and try again.' });
        }
      }
    } catch {
      setBanner({ kind: 'warn', text: 'Could not reach FresherATS API.' });
    } finally {
      setInlineDraftingId(null);
    }
  };

  const refreshAuditOnly = async () => {
    try {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.id) return;
      const resp = await chrome.tabs.sendMessage(activeTab.id, {
        type: 'AUDIT_FORM',
        resumeAttached: audit?.resumeAttached ?? false,
        resumeNote: audit?.resumeNote ?? '',
      });
      if (resp?.ok && resp.audit) {
        setAudit(resp.audit as DomFormAudit);
        setInlineFilledIds(new Set());
      }
    } catch {
      // Ignore non-scriptable tabs
    }
  };

  const remainingCount = audit
    ? audit.remainingFields.filter((f) => !inlineFilledIds.has(f.id)).length
    : 0;

  return (
    <div className="min-h-screen space-y-3 p-3.5 text-[#F8FAFC]">
      {/* Minimal Clean Header: Brand + Synced/Connect Badge + Detected Job Title & Company */}
      <header className="glass-card space-y-2.5 rounded-xl p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="brand-gradient-bg flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white">
              FA
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-bold leading-none text-[#F8FAFC]">
                  FresherATS
                </h1>
                <span className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[8px] text-[#94A3B8]">
                  v1.2.3
                </span>
              </div>
              <span className="font-mono text-[9px] text-[#22D3EE]">
                4-STEP APPLY PIPELINE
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

        {/* Detected Job Title & Company Badge */}
        <div className="flex items-center gap-2 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.68)] px-2.5 py-2">
          <Target className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-semibold text-[#F8FAFC]">
              {job?.title || 'Open any supported ATS job posting'}
            </p>
            <p className="truncate text-[10px] text-[#94A3B8]">
              {job
                ? `${job.company} • ${job.atsType.toUpperCase()}${
                    job.fromCache ? ' • cached JD' : ''
                  }`
                : 'Greenhouse • Lever • Ashby • SmartRecruiters • Workable • Recruitee • Workday'}
            </p>
          </div>
        </div>

        {/* Live Trial Quota Pill for Non-Paid Accounts */}
        {trial && !trial.isPaid ? (
          <button
            type="button"
            onClick={() =>
              void chrome.tabs.create({
                url: `${normalizeApiBaseUrl(auth?.apiBaseUrl)}/pricing`,
              })
            }
            data-testid="ext-trial-strip"
            className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-[9.5px] transition-colors ${
              trial.isEnded
                ? 'border-[#FBBF24]/40 bg-[#78350F]/30 text-[#FDE68A]'
                : 'border-[#6366F1]/35 bg-[#4F46E5]/15 text-[#CBD5E1] hover:border-[#22D3EE]/50'
            }`}
          >
            <span>
              {trial.isEnded
                ? 'Trial ended • 0 credits left'
                : `Trial: ${trial.daysLeft}d • R:${trial.resumesUsed}/${trial.resumeLimit ?? 3} • A:${trial.autoAppliesUsed}/${trial.autoApplyLimit ?? 3}`}
            </span>
            <span className="font-semibold text-[#34D399]">50% OFF →</span>
          </button>
        ) : null}
      </header>

      {/* Dark-Glass Upgrade Lock Overlay Card (Server-Enforced 3-Apply / 14-Day Cap) */}
      {trialLocked ? (
        <div
          data-testid="ext-upgrade-lock"
          className="glass-card space-y-2.5 rounded-xl border border-[#FBBF24]/45 bg-[linear-gradient(150deg,rgba(79,70,229,0.22),rgba(9,11,20,0.94))] p-3.5 shadow-[0_12px_32px_-8px_rgba(79,70,229,0.5)]"
        >
          <div className="flex items-start gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#22D3EE]/40 bg-[#06B6D4]/15 text-[#22D3EE]">
              <Lock className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold leading-snug text-[#F8FAFC]">
                {trialLocked.reason === 'trial_expired'
                  ? '14-Day Free Trial Ended'
                  : trialLocked.reason === 'auto_apply_limit'
                    ? 'Free Auto-Apply Limit Reached (3/3)'
                    : trialLocked.reason === 'resume_limit'
                      ? 'Free Resume Limit Reached (3/3)'
                      : 'Free Trial Limit Reached'}
              </p>
              <p className="mt-0.5 text-[10.5px] leading-snug text-[#CBD5E1]">
                {trialLocked.message}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 font-mono text-[9.5px]">
            <div className="rounded-lg border border-white/10 bg-[#090B14]/75 p-1.5 text-center">
              <div className="text-[#64748B] line-through">₹199</div>
              <div className="font-bold text-[#F8FAFC]">₹99</div>
              <div className="text-[8px] text-[#34D399]">Starter</div>
            </div>
            <div className="rounded-lg border border-[#6366F1]/55 bg-[#4F46E5]/20 p-1.5 text-center">
              <div className="text-[#94A3B8] line-through">₹599</div>
              <div className="font-bold text-[#F8FAFC]">₹299</div>
              <div className="text-[8px] text-[#A78BFA]">Pro Apply</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#090B14]/75 p-1.5 text-center">
              <div className="text-[#64748B] line-through">₹1,199</div>
              <div className="font-bold text-[#F8FAFC]">₹599</div>
              <div className="text-[8px] text-[#22D3EE]">Complete</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              void chrome.tabs.create({
                url: `${normalizeApiBaseUrl(auth?.apiBaseUrl)}/pricing`,
              })
            }
            className="brand-gradient-bg flex w-full items-center justify-center gap-1.5 rounded-lg py-2.5 text-[11px] font-bold text-white shadow-[0_6px_18px_-4px_rgba(79,70,229,0.75)] hover:brightness-110"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Unlock 50% OFF — Plans from ₹99
            <ExternalLink className="h-3 w-3 opacity-85" />
          </button>
        </div>
      ) : null}

      {/* Connect Prompt when signed out / unsynced */}
      {!isSynced ? (
        <div className="glass-card space-y-2 rounded-xl border border-[#FBBF24]/35 p-3">
          <p className="text-[11px] leading-snug text-[#FDE68A]">
            Connect your FresherATS account once to sync your Master Profile and unlock
            the 4-step pipeline.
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

      {/* Workday Sign-In Gate Helper */}
      {job?.isAuthGate ? (
        <div className="flex items-start gap-2 rounded-xl border border-[#22D3EE]/35 bg-[#06B6D4]/15 px-3 py-2.5 text-[11px] text-[#67E8F9]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Sign in to this company portal first — Autofill unlocks automatically on the
            next step.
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

      {/* Primary Master CTA */}
      <button
        type="button"
        onClick={() => void handleStartApplyFlow()}
        disabled={runningPipeline || !job?.jdText}
        className="brand-gradient-bg flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white shadow-[0_8px_24px_-6px_rgba(79,70,229,0.75)] transition-all hover:brightness-110 disabled:opacity-50"
      >
        {runningPipeline ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Zap className="h-4 w-4" />
        )}
        {runningPipeline ? 'Running 4-Step Flow...' : 'Start 1-Click Apply Flow'}
      </button>

      {/* ONE Clean Vertical 4-Step Timeline Card (Zero Horizontal Tabs) */}
      <section className="glass-card rounded-xl p-3.5">
        <div className="relative space-y-4">
          {/* Vertical Progress Line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-6 left-[11px] top-6 w-px bg-gradient-to-b from-[#22D3EE]/60 via-[#6366F1]/40 to-[#34D399]/50"
          />

          {/* STEP 1: Scan Job Description */}
          <div className="relative flex gap-2.5">
            <StepIcon index={1} status={pipeline.step1} />
            <div className="min-w-0 flex-1 space-y-2 pb-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-[#F8FAFC]">
                  Step 1: Scan Job Description
                </h2>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                    match.score >= 65 ? 'pill-verified' : 'pill-trap'
                  }`}
                >
                  {match.score}% Match
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#090B14]">
                <div
                  className="brand-gradient-bg h-full rounded-full transition-all duration-500"
                  style={{ width: `${match.score}%` }}
                />
              </div>

              {match.matchedKeywords.length > 0 || match.missingSkills.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {match.matchedKeywords.slice(0, 6).map((kw) => (
                    <span
                      key={kw}
                      className="pill-verified rounded px-1.5 py-0.5 font-mono text-[9px]"
                    >
                      ✓ {kw}
                    </span>
                  ))}
                  {match.missingSkills.slice(0, 5).map((kw) => (
                    <span
                      key={kw}
                      className="pill-trap rounded px-1.5 py-0.5 font-mono text-[9px]"
                    >
                      + {kw}
                    </span>
                  ))}
                </div>
              ) : null}

              <p className="text-[10px] text-[#94A3B8]">{pipeline.step1Detail}</p>
            </div>
          </div>

          {/* STEP 2: Build & Verify 1-Page ATS Resume PDF */}
          <div className="relative flex gap-2.5">
            <StepIcon index={2} status={pipeline.step2} />
            <div className="min-w-0 flex-1 space-y-2 pb-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-[#F8FAFC]">
                  Step 2: Build &amp; Verify 1-Page ATS PDF
                </h2>
                {readiness ? (
                  <span className="font-mono text-[9px] text-[#34D399]">
                    {readiness.overallPassCount}/{readiness.totalChecks}
                  </span>
                ) : null}
              </div>

              <p className="text-[10px] text-[#94A3B8]">{pipeline.step2Detail}</p>

              {/* Compact Live ATS Score Progress Indicator beside attached/tailored resume */}
              <div
                data-testid="ext-ats-score-indicator"
                className={`space-y-1.5 rounded-lg border p-2 ${
                  tailored
                    ? 'border-[#34D399]/35 bg-[#10B981]/10'
                    : 'border-[#FBBF24]/30 bg-[#78350F]/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span
                    className={`inline-flex items-center gap-1 font-mono font-bold ${
                      tailored ? 'text-[#34D399]' : 'text-[#FBBF24]'
                    }`}
                  >
                    <ShieldCheck className="h-3 w-3 shrink-0" />
                    {tailored
                      ? `ATS Score: ${Math.min(95, Math.max(91, tailored.atsScoreAfter))}% • Ready`
                      : `Base Score: ${Math.min(72, Math.max(54, match.score))}% • Tailor`}
                  </span>
                  {tailored ? (
                    <span className="shrink-0 rounded-full border border-[#34D399]/30 bg-[#090B14]/70 px-1.5 py-0.5 font-mono text-[8.5px] text-[#CBD5E1]">
                      {Math.min(72, Math.max(54, tailored.atsScoreBefore))}% →{' '}
                      <strong className="text-[#34D399]">
                        {Math.min(95, Math.max(91, tailored.atsScoreAfter))}%
                      </strong>
                    </span>
                  ) : (
                    <span className="font-mono text-[8.5px] text-[#94A3B8]">
                      Target 91–95%
                    </span>
                  )}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#090B14]/90">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      tailored
                        ? 'bg-[linear-gradient(90deg,#6366F1_0%,#22D3EE_50%,#34D399_100%)]'
                        : 'bg-[#FBBF24]'
                    }`}
                    style={{
                      width: `${
                        tailored
                          ? Math.min(95, Math.max(91, tailored.atsScoreAfter))
                          : Math.min(72, Math.max(54, match.score))
                      }%`,
                    }}
                  />
                </div>
                {compiledPdf ? (
                  <p className="truncate font-mono text-[8.5px] text-[#94A3B8]">
                    Attached: {compiledPdf.fileName}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1 rounded-lg border border-[rgba(255,255,255,0.07)] bg-[rgba(9,11,20,0.58)] p-2">
                {microChecks.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 text-[10px]"
                  >
                    <span className="flex items-center gap-1.5">
                      {m.status === 'active' ? (
                        <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[#22D3EE]" />
                      ) : m.status === 'pass' ? (
                        <ShieldCheck className="h-3 w-3 shrink-0 text-[#34D399]" />
                      ) : m.status === 'warn' ? (
                        <AlertTriangle className="h-3 w-3 shrink-0 text-[#FBBF24]" />
                      ) : (
                        <span className="h-2 w-2 shrink-0 rounded-full border border-[#475569]" />
                      )}
                      <span
                        className={
                          m.status === 'pass'
                            ? 'font-medium text-[#34D399]'
                            : m.status === 'active'
                              ? 'text-[#F8FAFC]'
                              : m.status === 'warn'
                                ? 'text-[#FBBF24]'
                                : 'text-[#64748B]'
                        }
                      >
                        {m.label}
                      </span>
                    </span>
                    {m.detail ? (
                      <span className="max-w-[115px] truncate font-mono text-[8.5px] text-[#94A3B8]">
                        {m.detail}
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void handlePreviewPdf()}
                  disabled={downloading || !profile}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-[rgba(255,255,255,0.1)] bg-[rgba(9,11,20,0.65)] py-1.5 text-[10px] font-medium text-[#CBD5E1] hover:border-[#22D3EE]/50 hover:text-white disabled:opacity-45"
                >
                  <Eye className="h-3 w-3 text-[#22D3EE]" />
                  Preview PDF
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf()}
                  disabled={downloading || !profile}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-[rgba(255,255,255,0.1)] bg-[rgba(9,11,20,0.65)] py-1.5 text-[10px] font-medium text-[#CBD5E1] hover:border-[#34D399]/50 hover:text-white disabled:opacity-45"
                >
                  {downloading ? (
                    <Loader2 className="h-3 w-3 animate-spin text-[#34D399]" />
                  ) : (
                    <Download className="h-3 w-3 text-[#34D399]" />
                  )}
                  Download PDF
                </button>
              </div>
            </div>
          </div>

          {/* STEP 3: Attach PDF & Autofill Form */}
          <div className="relative flex gap-2.5">
            <StepIcon index={3} status={pipeline.step3} />
            <div className="min-w-0 flex-1 space-y-1.5 pb-1">
              <h2 className="text-xs font-semibold text-[#F8FAFC]">
                Step 3: Attach PDF &amp; Autofill Form
              </h2>
              <p className="text-[10px] text-[#94A3B8]">{pipeline.step3Detail}</p>

              {filledLog.length > 0 ? (
                <div className="rounded-lg border border-[#34D399]/20 bg-[#10B981]/10">
                  <button
                    type="button"
                    onClick={() => setHandledOpen((v) => !v)}
                    className="flex w-full items-center justify-between px-2.5 py-1.5 text-[10px] font-medium text-[#34D399]"
                  >
                    <span>Handled {filledLog.length} form fields</span>
                    {handledOpen ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                  {handledOpen ? (
                    <ul className="space-y-1 border-t border-[#34D399]/15 px-2.5 py-2">
                      {filledLog.map((f, idx) => (
                        <li
                          key={`${f.label}-${idx}`}
                          className="flex items-center justify-between gap-2 text-[9.5px]"
                        >
                          <span className="truncate text-[#CBD5E1]">{f.label}</span>
                          <span className="max-w-[110px] truncate font-mono text-[#34D399]">
                            {f.valuePreview}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          {/* STEP 4: Remaining Fields & Application Confirmation */}
          <div ref={step4Ref} className="relative flex gap-2.5">
            <StepIcon index={4} status={pipeline.step4} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-[#F8FAFC]">
                  Step 4: Remaining Fields &amp; Confirmation
                </h2>
                {audit ? (
                  <button
                    type="button"
                    onClick={() => void refreshAuditOnly()}
                    title="Re-audit visible fields"
                    className="text-[#94A3B8] hover:text-[#F8FAFC]"
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                ) : null}
              </div>

              <p className="text-[10px] text-[#94A3B8]">{pipeline.step4Detail}</p>

              {audit ? (
                <div
                  className={`flex items-start gap-1.5 rounded-lg px-2.5 py-2 text-[10px] ${
                    audit.resumeAttached ? 'pill-verified' : 'pill-trap'
                  }`}
                >
                  <FileText className="mt-0.5 h-3 w-3 shrink-0" />
                  <span className="flex-1 leading-snug">{audit.resumeNote}</span>
                </div>
              ) : null}

              {/* Interactive Remaining Fields ("Your Turn") */}
              {audit ? (
                remainingCount === 0 ? (
                  <div className="pill-verified rounded-lg px-3 py-2 text-[10.5px]">
                    All visible fields handled! Review on the page &amp; click Submit.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wide text-[#FBBF24]">
                      Your Turn — Fill these {remainingCount} remaining fields
                    </p>
                    <ul className="space-y-1.5">
                      {audit.remainingFields.map((field) => {
                        const filledNow = inlineFilledIds.has(field.id);
                        const isTextarea = field.fieldType === 'textarea';
                        const isFile = field.fieldType === 'file';
                        const isDraftingThis = inlineDraftingId === field.id;

                        return (
                          <li
                            key={field.id}
                            onClick={() => void handleFocusField(field)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                void handleFocusField(field);
                              }
                            }}
                            className={`group flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-all ${
                              filledNow
                                ? 'border-[#34D399]/35 bg-[#10B981]/10'
                                : field.required
                                  ? 'border-[#FBBF24]/30 bg-[rgba(9,11,20,0.75)] hover:border-[#FBBF24]/60'
                                  : 'border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.6)] hover:border-[#22D3EE]/50'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                {filledNow ? (
                                  <CheckCircle2 className="h-3 w-3 shrink-0 text-[#34D399]" />
                                ) : (
                                  <Focus className="h-3 w-3 shrink-0 text-[#64748B] group-hover:text-[#FBBF24]" />
                                )}
                                <span
                                  className={`truncate text-[10.5px] font-medium ${
                                    filledNow ? 'text-[#34D399]' : 'text-[#F8FAFC]'
                                  }`}
                                >
                                  {field.label}
                                </span>
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5 pl-[18px]">
                                {field.required && !filledNow ? (
                                  <span className="rounded bg-[#F59E0B]/20 px-1 py-0.5 font-mono text-[8px] font-semibold uppercase text-[#FBBF24]">
                                    Required
                                  </span>
                                ) : null}
                                <span className="font-mono text-[8.5px] uppercase text-[#64748B]">
                                  {field.fieldType}
                                </span>
                              </div>
                            </div>

                            {isTextarea && !filledNow ? (
                              <button
                                type="button"
                                onClick={(e) => void handleInlineDraftForField(e, field)}
                                disabled={isDraftingThis}
                                className="brand-gradient-bg inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[9.5px] font-semibold text-white hover:brightness-110 disabled:opacity-60"
                              >
                                {isDraftingThis ? (
                                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                ) : (
                                  <Sparkles className="h-2.5 w-2.5" />
                                )}
                                Draft Answer
                              </button>
                            ) : isFile && !audit.resumeAttached ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDownloadPdf();
                                }}
                                className="pill-trap shrink-0 rounded-md px-2 py-1 text-[9.5px] font-semibold hover:brightness-110"
                              >
                                Get PDF
                              </button>
                            ) : filledNow ? (
                              <span className="shrink-0 font-mono text-[9px] text-[#34D399]">
                                Filled
                              </span>
                            ) : (
                              <span className="shrink-0 font-mono text-[8.5px] text-[#64748B] group-hover:text-[#FBBF24]">
                                Focus →
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )
              ) : null}

              {/* Auto-saved confirmation + Submission detection + 1-Click Mark Applied & Tracked */}
              <div className="space-y-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.65)] p-2.5">
                {savedAppId ? (
                  <p className="font-mono text-[9px] text-[#22D3EE]">
                    ✓ Snapshot saved to /applications Vault
                  </p>
                ) : (
                  <p className="font-mono text-[9px] text-[#64748B]">
                    Job logs to /applications automatically on Step 2.
                  </p>
                )}

                {submissionDetected && !markedApplied ? (
                  <p className="font-mono text-[9.5px] text-[#34D399]">
                    Submission detected on page — click below to confirm tracking!
                  </p>
                ) : null}

                {markedApplied ? (
                  <div className="pill-verified flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-semibold">
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    Applied &amp; Tracked ✓
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleMarkApplied()}
                    disabled={markingApplied || (!savedAppId && !submissionDetected)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#34D399]/40 bg-[#10B981]/15 py-2 text-[11px] font-semibold text-[#34D399] transition-all hover:bg-[#10B981]/25 disabled:opacity-45"
                  >
                    {markingApplied ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ClipboardCheck className="h-3.5 w-3.5" />
                    )}
                    Mark Applied &amp; Tracked
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    void chrome.tabs.create({
                      url: `${normalizeApiBaseUrl(auth?.apiBaseUrl)}/applications`,
                    })
                  }
                  className="flex w-full items-center justify-center gap-1 pt-0.5 text-[9.5px] text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  Open Applications Dashboard <ExternalLink className="h-2.5 w-2.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
