import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pdf } from '@react-pdf/renderer';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  Download,
  ExternalLink,
  FileText,
  Focus,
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
import type {
  DomFormAudit,
  FilledFieldReport,
  RemainingFieldReport,
  ScannedJobInfo,
} from '../content/adapters/generic';

const PROD_CONNECT_URL = 'https://fresherats-f3ee.vercel.app/extension?autosync=1';
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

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
  { id: 'roleTitle', label: 'Header Role Title Matched', status: 'idle' },
  { id: 'noHallucination', label: 'Zero Hallucinated Skills', status: 'idle' },
  { id: 'onePageFit', label: 'Strict 1-Page Vector Fit', status: 'idle' },
];

const INITIAL_PIPELINE: PipelineState = {
  step1: 'idle',
  step1Detail: 'Automatically scans JD role, company & required skills.',
  step2: 'idle',
  step2Detail: 'Generates tailored 1-page vector PDF from Master Profile.',
  step3: 'idle',
  step3Detail: 'Attaches PDF & fills inputs with live emerald highlights.',
  step4: 'idle',
  step4Detail: 'Audits remaining empty fields for quick manual completion.',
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

  // Every prioritized skill token must already exist somewhere in the candidate's real Master Profile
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
  const [scanning, setScanning] = useState(false);
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const [pipeline, setPipeline] = useState<PipelineState>(INITIAL_PIPELINE);
  const [microChecks, setMicroChecks] = useState<MicroCheck[]>(INITIAL_MICRO_CHECKS);
  const [audit, setAudit] = useState<DomFormAudit | null>(null);
  const [filledLog, setFilledLog] = useState<FilledFieldReport[]>([]);
  const [handledOpen, setHandledOpen] = useState(false);
  const [savedAppId, setSavedAppId] = useState<string | null>(null);
  const [inlineDraftingId, setInlineDraftingId] = useState<string | null>(null);
  const [inlineFilledIds, setInlineFilledIds] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);

  // Collapsible Ad-Hoc Open Questions helper
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const [selectedQuestion, setSelectedQuestion] = useState('');
  const [draftAnswer, setDraftAnswer] = useState('');
  const [drafting, setDrafting] = useState(false);

  const step4Ref = useRef<HTMLDivElement | null>(null);

  const isSynced = Boolean(
    profile && (profile.basics?.fullName?.trim() || auth?.accessToken || auth?.userEmail)
  );

  const loadStoredAuth = useCallback(async () => {
    try {
      const data = await chrome.storage.local.get(['fresherAtsAuth']);
      const stored = (data.fresherAtsAuth as StoredAuthSession | undefined) ?? null;
      setAuth(stored);
      if (stored?.masterProfile) {
        setProfile(stored.masterProfile);
      }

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
      // Storage unavailable during preview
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
                  step1Detail: `${scanned.title} • ${scanned.company}${scanned.fromCache ? ' (cached JD)' : ''}`,
                }
              : prev
          );
        }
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

    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area !== 'local') return;
      if (changes.fresherAtsAuth?.newValue) {
        const next = changes.fresherAtsAuth.newValue as StoredAuthSession;
        setAuth(next);
        if (next.masterProfile) setProfile(next.masterProfile);
        setBanner({ kind: 'ok', text: 'Profile synced cleanly from FresherATS.' });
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
    setAudit(null);
    setFilledLog([]);
    setSavedAppId(null);
    setInlineFilledIds(new Set());
    setMicroChecks(INITIAL_MICRO_CHECKS);
    setPipeline({
      ...INITIAL_PIPELINE,
      step1: 'active',
      step1Detail: `Checking ${job.title} @ ${job.company}...`,
    });

    try {
      // ── STEP 1: JD Scan & Skill Check ──
      await sleep(550);
      setPipeline((prev) => ({
        ...prev,
        step1: 'done',
        step1Detail: `${match.matchedKeywords.length} matched • ${match.missingSkills.length} missing (${match.score}% baseline)`,
        step2: 'active',
        step2Detail: 'Tailoring zero-hallucination 1-page resume via AI...',
      }));

      // ── STEP 2: ATS PDF Tailor & Verification ──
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

      if (!tailorResp?.ok || !tailorResp.data?.tailored) {
        const msg =
          tailorResp?.data?.error ||
          tailorResp?.error ||
          'Could not reach FresherATS API.';
        setMicro('roleTitle', 'warn');
        setPipeline((prev) => ({ ...prev, step2: 'error', step2Detail: msg }));
        setBanner({ kind: 'warn', text: msg });
        return;
      }

      const activeTailored = tailorResp.data.tailored as TailoredResume;
      const appId = (tailorResp.data.applicationId as string | null) ?? null;
      setTailored(activeTailored);
      setSavedAppId(appId);

      // Compile the real 1-page vector PDF
      const { blob, fileName } = await compilePdfBlob(profile, activeTailored);
      const evalReport = evaluateAtsReadiness({
        profile,
        tailored: activeTailored,
        jdTitle: job.title,
        jdText: job.jdText,
      });

      // Live Micro-Check 1: Header Role Title Matched
      const titleCheck = evalReport.checks.find((c) => c.id === 'target_role');
      const titleOk = titleCheck ? titleCheck.status === 'pass' : Boolean(activeTailored.targetRoleTitle);
      setMicro(
        'roleTitle',
        titleOk ? 'pass' : 'warn',
        activeTailored.targetRoleTitle || job.title
      );
      await sleep(550);

      // Live Micro-Check 2: Zero Hallucinated Skills
      setMicro('noHallucination', 'active');
      await sleep(550);
      const strictGround = checkHallucinationFree(profile, activeTailored);
      setMicro(
        'noHallucination',
        strictGround ? 'pass' : 'warn',
        strictGround ? '100% grounded in Master Profile' : 'Review prioritized skills'
      );

      // Live Micro-Check 3: Strict 1-Page Vector Fit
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
        step3Detail: 'Attaching tailored PDF to resume upload field...',
      }));

      // ── STEP 3: Resume Attach & Form Autofill (with emerald page highlights) ──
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
            ? `PDF attached! Filling form inputs sequentially...`
            : `Filling form inputs sequentially (manual PDF upload ready)...`,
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
            // Leave domAudit null if tab isn't scriptable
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
            // Auth gate page may not expose form fields
          }
        }

        // Let staggered 800ms emerald highlights play out visibly on the webpage
        await sleep(filledCount > 0 ? 750 : 500);
      }

      const step3SummaryParts: string[] = [];
      step3SummaryParts.push(resumeAttached ? 'PDF attached' : 'Use Download PDF');
      if (job.isAuthGate) {
        step3SummaryParts.push('Sign in to portal first');
      } else {
        step3SummaryParts.push(`Filled ${filledCount} field${filledCount === 1 ? '' : 's'}`);
      }

      setFilledLog(filledFields);
      setPipeline((prev) => ({
        ...prev,
        step3: resumeAttached || filledCount > 0 ? 'done' : 'warn',
        step3Detail: step3SummaryParts.join(' • '),
        step4: 'active',
        step4Detail: 'Auditing remaining empty fields for your review...',
      }));

      // ── STEP 4: Review & Remaining Fields ("Your Turn") ──
      await sleep(550);
      if (domAudit) {
        setAudit(domAudit);
      }
      const remCount = domAudit?.remainingFields.length ?? 0;
      const reqCount =
        domAudit?.remainingFields.filter((f) => f.required).length ?? 0;

      setPipeline((prev) => ({
        ...prev,
        step4: remCount === 0 ? 'done' : 'warn',
        step4Detail:
          remCount === 0
            ? 'All visible fields handled — review & submit!'
            : `${remCount} remaining field${remCount === 1 ? '' : 's'}${
                reqCount > 0 ? ` (${reqCount} required)` : ''
              } — your turn below.`,
      }));

      setBanner({
        kind: 'ok',
        text:
          remCount === 0
            ? 'All set! Review your application on the page before clicking Submit.'
            : `Co-Pilot handled ${filledCount + (resumeAttached ? 1 : 0)} item${
                filledCount + (resumeAttached ? 1 : 0) === 1 ? '' : 's'
              }. Complete the remaining fields below.`,
      });

      window.setTimeout(() => {
        step4Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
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
        setBanner({
          kind: 'warn',
          text: resp?.data?.error || resp?.error || 'Could not draft grounded answer.',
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
          setBanner({ kind: 'ok', text: `Drafted & inserted answer for "${field.label}".` });
        } else {
          setDraftAnswer(answerText);
          setSelectedQuestion(field.label);
          setQuestionsOpen(true);
          setBanner({
            kind: 'warn',
            text: 'Draft ready in Open Questions below — paste into field manually.',
          });
        }
      }
    } catch {
      setBanner({ kind: 'warn', text: 'Could not reach FresherATS API.' });
    } finally {
      setInlineDraftingId(null);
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

  return (
    <div className="min-h-screen space-y-3 p-3.5 text-[#F8FAFC]">
      {/* Unified Header */}
      <header className="glass-card rounded-xl p-3">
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
                  v1.2.1
                </span>
              </div>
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
      </header>

      {/* Connect Prompt */}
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

      {/* Workday / Portal Sign-In Helper */}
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

      {/* Primary CTA + Secondary PDF Fallback */}
      <div className="space-y-2">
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
          {runningPipeline ? 'Running 4-Step Co-Pilot...' : '1-Click Tailor & Autofill'}
        </button>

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
      </div>

      {/* Deliberate 4-Step Vertical Stepper */}
      <section className="glass-card rounded-xl p-3.5">
        <div className="relative space-y-3.5">
          {/* Vertical connector line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-5 left-[11px] top-5 w-px bg-gradient-to-b from-[#22D3EE]/50 via-[rgba(255,255,255,0.14)] to-[#34D399]/35"
          />

          {/* STEP 1: JD Scan & Skill Check */}
          <div className="relative flex gap-2.5">
            <StepIcon index={1} status={pipeline.step1} />
            <div className="min-w-0 flex-1 space-y-2 pb-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-[#F8FAFC]">
                  JD Scan &amp; Skill Check
                </h2>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                    match.score >= 65 ? 'pill-verified' : 'pill-trap'
                  }`}
                >
                  {match.score}%
                </span>
              </div>

              <div className="flex items-start gap-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.65)] px-2.5 py-2">
                <Target className="mt-0.5 h-3 w-3 shrink-0 text-[#22D3EE]" />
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

          {/* STEP 2: ATS PDF Tailor & Verification */}
          <div className="relative flex gap-2.5">
            <StepIcon index={2} status={pipeline.step2} />
            <div className="min-w-0 flex-1 space-y-1.5 pb-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-[#F8FAFC]">
                  ATS PDF Tailor &amp; Verification
                </h2>
                {readiness ? (
                  <span className="font-mono text-[9px] text-[#34D399]">
                    {readiness.overallPassCount}/{readiness.totalChecks}
                  </span>
                ) : null}
              </div>

              <p className="text-[10px] text-[#94A3B8]">{pipeline.step2Detail}</p>

              <div className="space-y-1 rounded-lg border border-[rgba(255,255,255,0.07)] bg-[rgba(9,11,20,0.55)] p-2">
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
            </div>
          </div>

          {/* STEP 3: Resume Attach & Form Autofill */}
          <div className="relative flex gap-2.5">
            <StepIcon index={3} status={pipeline.step3} />
            <div className="min-w-0 flex-1 space-y-1.5 pb-1">
              <h2 className="text-xs font-semibold text-[#F8FAFC]">
                Resume Attach &amp; Form Autofill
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
                          <span className="max-w-[115px] truncate font-mono text-[#34D399]">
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

          {/* STEP 4: Review & Remaining Fields ("Your Turn") */}
          <div ref={step4Ref} className="relative flex gap-2.5">
            <StepIcon index={4} status={pipeline.step4} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-[#F8FAFC]">
                  Remaining Fields — Your Turn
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

              {/* Post-autofill Resume Status Notice */}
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

              {/* Handled summary badges */}
              {savedAppId ? (
                <p className="font-mono text-[9px] text-[#34D399]">
                  ✓ Saved tailored snapshot to Applications Vault
                </p>
              ) : null}

              {/* Interactive Remaining Fields List */}
              {audit ? (
                audit.remainingFields.length === 0 ? (
                  <div className="pill-verified rounded-lg px-3 py-2 text-[11px]">
                    All visible fields look filled! Do a final review on the page and click
                    Submit.
                  </div>
                ) : (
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
                                void handleDownloadFallback();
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
                )
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Collapsible Ad-Hoc Auto-Fill Open Questions Section */}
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
