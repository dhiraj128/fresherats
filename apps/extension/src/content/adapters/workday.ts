import type { MasterProfile } from '@fresher-ats/shared';
import {
  type AtsAdapter,
  fillMatchingInputs,
  findOpenTextareas,
  insertAnswerIntoTextarea,
} from './generic';

/**
 * Workday uses deeply nested React-controlled inputs with `data-automation-id`.
 * Always pair Workday autofill with the 1-click Download Tailored PDF fallback
 * in case a multi-step wizard replaces its file dropzone dynamically.
 */
export const workdayAdapter: AtsAdapter = {
  name: 'workday',
  matches: (hostname) => hostname.includes('myworkdayjobs.com'),
  scanJob: () => {
    const title =
      document.querySelector('[data-automation-id="jobPostingHeader"], h2, h1')
        ?.textContent?.trim() || document.title;
    const company = window.location.hostname.split('.')[0] || 'Workday Company';
    const jdNode =
      document.querySelector('[data-automation-id="jobPostingDescription"], main') ??
      document.body;
    return {
      atsType: 'workday',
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
    const cityOnly = (profile.basics.location || '').split(',')[0].trim();

    return fillMatchingInputs(profile, [
      { query: 'input[data-automation-id="legalNameSection_firstName"]', value: firstName },
      { query: 'input[data-automation-id="legalNameSection_lastName"]', value: lastName },
      { query: 'input[data-automation-id="addressSection_city"]', value: cityOnly },
      { query: 'input[data-automation-id="email"], input[type="email"]', value: profile.basics.email },
      { query: 'input[data-automation-id="phone-number"], input[type="tel"]', value: profile.basics.phone },
      { query: 'input[data-automation-id="linkedinQuestion"], input[name*="linkedin" i]', value: profile.basics.linkedin },
      { query: 'input[data-automation-id="websiteQuestion"], input[name*="github" i]', value: profile.basics.github || profile.basics.portfolio },
    ]);
  },
  insertAnswer: insertAnswerIntoTextarea,
};
