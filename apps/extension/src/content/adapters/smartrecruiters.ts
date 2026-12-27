import type { MasterProfile } from '@fresher-ats/shared';
import {
  type AtsAdapter,
  fillMatchingInputs,
  findOpenTextareas,
  insertAnswerIntoTextarea,
} from './generic';

export const smartrecruitersAdapter: AtsAdapter = {
  name: 'smartrecruiters',
  matches: (hostname) => hostname.includes('smartrecruiters.com'),
  scanJob: () => {
    const title =
      document.querySelector('h1.job-title, h1')?.textContent?.trim() ||
      document.title;
    const company =
      document.querySelector('.brand-title, .company-name')?.textContent?.trim() ||
      window.location.pathname.split('/').filter(Boolean)[0] ||
      'SmartRecruiters Company';
    const jdNode =
      document.querySelector('[itemprop="description"], .job-sections, main') ??
      document.body;
    return {
      atsType: 'smartrecruiters',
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
      { query: 'input[data-test="first-name-input"], input[name="firstName"]', value: firstName },
      { query: 'input[data-test="last-name-input"], input[name="lastName"]', value: lastName },
      { query: 'input[data-test="email-input"], input[type="email"]', value: profile.basics.email },
      { query: 'input[data-test="phone-input"], input[type="tel"]', value: profile.basics.phone },
      { query: 'input[name*="city" i], input[name*="location" i]', value: profile.basics.location },
      { query: 'input[name*="linkedin" i], input[placeholder*="linkedin" i]', value: profile.basics.linkedin },
      { query: 'input[name*="website" i], input[placeholder*="portfolio" i]', value: profile.basics.portfolio || profile.basics.github },
    ]);
  },
  insertAnswer: insertAnswerIntoTextarea,
};
