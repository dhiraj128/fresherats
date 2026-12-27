import type { MasterProfile } from '@fresher-ats/shared';
import {
  type AtsAdapter,
  fillMatchingInputs,
  findOpenTextareas,
  insertAnswerIntoTextarea,
} from './generic';

export const workableAdapter: AtsAdapter = {
  name: 'workable',
  matches: (hostname) => hostname.includes('workable.com'),
  scanJob: () => {
    const title =
      document.querySelector('[data-ui="job-title"], h1')?.textContent?.trim() ||
      document.title;
    const company =
      document.querySelector('[data-ui="company-name"]')?.textContent?.trim() ||
      window.location.pathname.split('/').filter(Boolean)[0] ||
      'Workable Company';
    const jdNode =
      document.querySelector('[data-ui="job-description"], main') ?? document.body;
    return {
      atsType: 'workable',
      title,
      company,
      jdText: (jdNode.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 12000),
      url: window.location.href,
      detectedQuestions: findOpenTextareas(),
    };
  },
  autofill: (profile: MasterProfile) => {
    const [firstName = '', ...rest] = (profile.basics.fullName || '').trim().split(/\s+/);
    const lastName = rest.join(' ');
    return fillMatchingInputs(profile, [
      { query: 'input[name="firstname"], input[data-ui="firstname"]', value: firstName },
      { query: 'input[name="lastname"], input[data-ui="lastname"]', value: lastName },
      { query: 'input[name="email"], input[data-ui="email"]', value: profile.basics.email },
      { query: 'input[name="phone"], input[data-ui="phone"]', value: profile.basics.phone },
      { query: 'input[name="address"], input[name*="location" i]', value: profile.basics.location },
      { query: 'input[name*="linkedin" i]', value: profile.basics.linkedin },
      { query: 'input[name*="github" i]', value: profile.basics.github },
    ]);
  },
  insertAnswer: insertAnswerIntoTextarea,
};
