import type { MasterProfile } from '@fresher-ats/shared';
import {
  type AtsAdapter,
  fillMatchingInputs,
  findOpenTextareas,
  insertAnswerIntoTextarea,
} from './adapters/generic';
import { greenhouseAdapter } from './adapters/greenhouse';
import { leverAdapter } from './adapters/lever';
import { ashbyAdapter } from './adapters/ashby';
import { smartrecruitersAdapter } from './adapters/smartrecruiters';
import { workableAdapter } from './adapters/workable';
import { recruiteeAdapter } from './adapters/recruitee';
import { workdayAdapter } from './adapters/workday';
import { attachPdfBytesToFileInput } from './file-injector';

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

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const adapter = getActiveAdapter();

  if (message?.type === 'SCAN_JD') {
    sendResponse({ ok: true, job: adapter.scanJob() });
    return false;
  }

  if (message?.type === 'AUTOFILL_FIELDS') {
    const profile = message.profile as MasterProfile;
    const filledCount = adapter.autofill(profile);
    sendResponse({ ok: true, adapter: adapter.name, filledCount });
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
      message.question as string,
      message.answer as string
    );
    sendResponse({ ok: inserted });
    return false;
  }

  return false;
});
