import type { MasterProfile } from '@fresher-ats/shared';
import {
  type AtsAdapter,
  fillMatchingInputs,
  findOpenTextareas,
  insertAnswerIntoTextarea,
} from './generic';

export const ashbyAdapter: AtsAdapter = {
  name: 'ashby',
  matches: (hostname) => hostname.includes('jobs.ashbyhq.com'),
  scanJob: () => {
    const title = document.querySelector('h1')?.textContent?.trim() || document.title;
    const company =
      window.location.pathname.split('/').filter(Boolean)[0] || 'Ashby Company';
    const jdNode =
      document.querySelector('[class*="description"], main') ?? document.body;
    return {
      atsType: 'ashby',
      title,
      company,
      jdText: (jdNode.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 12000),
      url: window.location.href,
      detectedQuestions: findOpenTextareas(),
    };
  },
  autofill: (profile: MasterProfile) =>
    fillMatchingInputs(profile, [
      { query: 'input[name="_systemfield_name"], input[placeholder*="name" i]', value: profile.basics.fullName },
      { query: 'input[name="_systemfield_email"], input[type="email"]', value: profile.basics.email },
      { query: 'input[type="tel"], input[name*="phone" i]', value: profile.basics.phone },
      { query: 'input[name*="linkedin" i], input[placeholder*="linkedin" i]', value: profile.basics.linkedin },
      { query: 'input[name*="github" i], input[placeholder*="github" i]', value: profile.basics.github },
      { query: 'input[name*="location" i], input[placeholder*="city" i]', value: profile.basics.location },
    ]),
  insertAnswer: insertAnswerIntoTextarea,
};
