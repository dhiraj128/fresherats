import { extractKeywordsFromText, type MasterProfile } from '@fresher-ats/shared';
import {
  type AtsAdapter,
  type ScannedJobInfo,
  auditVisibleFormFields,
  consumeAutofillLog,
  detectAuthGate,
  detectFormCapabilities,
  fillMatchingInputs,
  findOpenTextareas,
  focusAndHighlightFieldById,
  insertAnswerIntoTextarea,
  resetAutofillLog,
} from './adapters/generic';
import { greenhouseAdapter } from './adapters/greenhouse';
import { leverAdapter } from './adapters/lever';
import { ashbyAdapter } from './adapters/ashby';
import { smartrecruitersAdapter } from './adapters/smartrecruiters';
import { workableAdapter } from './adapters/workable';
import { recruiteeAdapter } from './adapters/recruitee';
import { workdayAdapter } from './adapters/workday';
import { attachPdfBytesToFileInput } from './file-injector';

interface CachedJobEntry {
  atsType: string;
  company: string;
  roleTitle: string;
  jdText: string;
  skills: string[];
  url: string;
  cachedAt: string;
}

const fallbackAdapter: AtsAdapter = {
  name: 'generic',
  matches: () => true,
  scanJob: () => ({
    atsType: 'generic',
    title: document.querySelector('h1')?.textContent?.trim() || document.title,
    company: window.location.hostname.replace(/^www\./, ''),
    jdText: (document.body.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 12000),
    url: window.location.href,
    detectedQuestions: findOpenTextareas(),
  }),
  autofill: (profile: MasterProfile) =>
    fillMatchingInputs(profile, [
      { query: 'input[name*="name" i], input[autocomplete="name"]', value: profile.basics.fullName },
      { query: 'input[type="email"], input[name*="email" i]', value: profile.basics.email },
      { query: 'input[type="tel"], input[name*="phone" i]', value: profile.basics.phone },
      { query: 'input[name*="linkedin" i]', value: profile.basics.linkedin },
      { query: 'input[name*="github" i]', value: profile.basics.github },
    ]),
  insertAnswer: insertAnswerIntoTextarea,
};

const ADAPTERS: AtsAdapter[] = [
  greenhouseAdapter,
  leverAdapter,
  ashbyAdapter,
  smartrecruitersAdapter,
  workableAdapter,
  recruiteeAdapter,
  workdayAdapter,
  fallbackAdapter,
];

function getActiveAdapter(): AtsAdapter {
  const host = window.location.hostname.toLowerCase();
  return ADAPTERS.find((adapter) => adapter.matches(host)) ?? fallbackAdapter;
}

function isApplicationWizardTitle(title: string): boolean {
  return /^(create account|sign in|log in|autofill with resume|my information|my experience|application questions|voluntary disclosures|self identify|review|apply)/i.test(
    title.trim()
  );
}

function looksLikeRealJobPosting(job: ScannedJobInfo, isAuthGate: boolean): boolean {
  if (isAuthGate) return false;
  if (!job.jdText || job.jdText.length < 220) return false;
  const urlLower = window.location.href.toLowerCase();
  // Avoid overwriting real JD with generic "My Information" / "Autofill with Resume" wizard text
  if (/\/(apply|autofillwithresume|myinformation|myexperience|applicationquestions)(\/|\?|$)/.test(urlLower)) {
    const jdNode = document.querySelector(
      '[data-automation-id="jobPostingDescription"], #content .job__description, [itemprop="description"], [data-ui="job-description"], [data-testid="offer-description"]'
    );
    if (!jdNode) return false;
  }
  if (isApplicationWizardTitle(job.title)) return false;
  return true;
}

async function readCachedJobForHost(hostname: string): Promise<CachedJobEntry | null> {
  try {
    const data = await chrome.storage.local.get(['cachedJobsByHost']);
    const map = (data.cachedJobsByHost as Record<string, CachedJobEntry>) || {};
    return map[hostname.toLowerCase()] ?? null;
  } catch {
    return null;
  }
}

async function saveCachedJobForHost(hostname: string, job: ScannedJobInfo): Promise<void> {
  const entry: CachedJobEntry = {
    atsType: job.atsType,
    company: job.company,
    roleTitle: job.title,
    jdText: job.jdText.slice(0, 12000),
    skills: extractKeywordsFromText(job.jdText),
    url: job.url,
    cachedAt: new Date().toISOString(),
  };
  try {
    const data = await chrome.storage.local.get(['cachedJobsByHost']);
    const map = (data.cachedJobsByHost as Record<string, CachedJobEntry>) || {};
    map[hostname.toLowerCase()] = entry;
    await chrome.storage.local.set({ cachedJobsByHost: map });
  } catch {
    // Best-effort storage
  }
}

async function scanWithCache(): Promise<ScannedJobInfo> {
  const adapter = getActiveAdapter();
  const hostname = window.location.hostname.toLowerCase();
  const live = adapter.scanJob();
  const isAuthGate = detectAuthGate();
  const caps = detectFormCapabilities();
  const questions = findOpenTextareas();

  if (looksLikeRealJobPosting(live, isAuthGate)) {
    await saveCachedJobForHost(hostname, live);
    return {
      ...live,
      detectedQuestions: questions,
      isAuthGate: false,
      fromCache: false,
      ...caps,
    };
  }

  // On Create Account / Sign In, Autofill with Resume, or My Information: reuse cached JD!
  const cached = await readCachedJobForHost(hostname);
  if (cached) {
    return {
      atsType: adapter.name,
      title: cached.roleTitle || live.title,
      company: cached.company || live.company,
      jdText: cached.jdText,
      url: cached.url || live.url,
      detectedQuestions: questions,
      isAuthGate,
      fromCache: true,
      ...caps,
    };
  }

  return {
    ...live,
    detectedQuestions: questions,
    isAuthGate,
    fromCache: false,
    ...caps,
  };
}

// Automatically cache JD when visiting a posting page (including Workday React SPA steps)
let cacheTimer: number | null = null;
function scheduleAutoCache() {
  if (cacheTimer !== null) window.clearTimeout(cacheTimer);
  cacheTimer = window.setTimeout(() => {
    void scanWithCache();
  }, 600);
}

scheduleAutoCache();

// Hook SPA route transitions (Workday / Ashby / Greenhouse React routers)
let lastUrl = window.location.href;
window.setInterval(() => {
  if (window.location.href !== lastUrl) {
    lastUrl = window.location.href;
    scheduleAutoCache();
  }
}, 1200);

window.addEventListener('popstate', scheduleAutoCache);

// Detect final application form submission and record timestamp per host for Step 4 confirmation
async function recordSubmissionSignal(trigger: string) {
  const host = window.location.hostname.toLowerCase();
  try {
    const data = await chrome.storage.local.get(['submittedJobsByHost']);
    const map = (data.submittedJobsByHost as Record<string, { url: string; submittedAt: string; trigger: string }>) || {};
    map[host] = {
      url: window.location.href,
      submittedAt: new Date().toISOString(),
      trigger,
    };
    await chrome.storage.local.set({ submittedJobsByHost: map });
  } catch {
    // Best-effort tracking signal
  }
}

document.addEventListener(
  'submit',
  (ev) => {
    const form = ev.target as HTMLFormElement | null;
    if (!form) return;
    const text = (form.textContent || '').toLowerCase();
    if (/resume|cv|application|linkedin|email|phone/.test(text)) {
      void recordSubmissionSignal('form_submit');
    }
  },
  true
);

document.addEventListener(
  'click',
  (ev) => {
    const target = ev.target as HTMLElement | null;
    const btn = target?.closest('button, input[type="submit"]') as HTMLElement | null;
    if (!btn) return;
    const label = (btn.textContent || (btn as HTMLInputElement).value || '').trim();
    if (/^(submit|submit application|complete application|finish application)$/i.test(label)) {
      void recordSubmissionSignal('submit_button');
    }
  },
  true
);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const adapter = getActiveAdapter();

  if (message?.type === 'SCAN_JD') {
    void scanWithCache().then((job) => {
      sendResponse({ ok: true, job });
    });
    return true;
  }

  if (message?.type === 'AUTOFILL_FIELDS') {
    const profile = message.profile as MasterProfile;
    resetAutofillLog();
    const filledCount = adapter.autofill(profile);
    const filledFields = consumeAutofillLog();
    const audit = auditVisibleFormFields(
      Boolean(message.resumeAttached),
      typeof message.resumeNote === 'string' ? message.resumeNote : '',
      filledFields
    );
    sendResponse({ ok: true, adapter: adapter.name, filledCount, filledFields, audit });
    return false;
  }

  if (message?.type === 'AUDIT_FORM') {
    const audit = auditVisibleFormFields(
      Boolean(message.resumeAttached),
      typeof message.resumeNote === 'string' ? message.resumeNote : '',
      []
    );
    sendResponse({ ok: true, adapter: adapter.name, audit });
    return false;
  }

  if (message?.type === 'FOCUS_FIELD') {
    const focused = focusAndHighlightFieldById(String(message.fieldId || ''));
    sendResponse({ ok: focused });
    return false;
  }

  if (message?.type === 'ATTACH_RESUME_PDF') {
    const result = attachPdfBytesToFileInput(
      message.bytes as number[],
      message.fileName as string
    );
    sendResponse({ ok: result.attached, ...result });
    return false;
  }

  if (message?.type === 'INSERT_ANSWER') {
    const inserted = adapter.insertAnswer(
      String(message.question || ''),
      String(message.answer || ''),
      typeof message.fieldId === 'string' ? message.fieldId : undefined
    );
    sendResponse({ ok: inserted });
    return false;
  }

  return false;
});
