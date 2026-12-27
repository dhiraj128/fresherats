import type { MasterProfile } from '@fresher-ats/shared';
import {
  type AtsAdapter,
  fillMatchingInputs,
  findOpenTextareas,
  insertAnswerIntoTextarea,
} from './generic';

export const recruiteeAdapter: AtsAdapter = {
  name: 'recruitee',
  matches: (hostname) => hostname.includes('recruitee.com'),
  scanJob: () => {
    const title = document.querySelector('h1')?.textContent?.trim() || document.title;
    const company =
      window.location.hostname.split('.')[0] || 'Recruitee Company';
    const jdNode =
      document.querySelector('[data-testid="offer-description"], .description, main') ??
      document.body;
    return {
      atsType: 'recruitee',
      title,
      company,
      jdText: (jdNode.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 12000),
      url: window.location.href,
      detectedQuestions: findOpenTextareas(),
    };
  },
  autofill: (profile: MasterProfile) =>
    fillMatchingInputs(profile, [
      { query: 'input[name="candidate.name"], input[name="name"]', value: profile.basics.fullName },
      { query: 'input[name="candidate.email"], input[type="email"]', value: profile.basics.email },
      { query: 'input[name="candidate.phone"], input[type="tel"]', value: profile.basics.phone },
      { query: 'input[name*="linkedin" i]', value: profile.basics.linkedin },
      { query: 'input[name*="github" i]', value: profile.basics.github },
      { query: 'input[name*="portfolio" i], input[name*="website" i]', value: profile.basics.portfolio },
    ]),
  insertAnswer: insertAnswerIntoTextarea,
};
