import type { MasterProfile } from '@fresher-ats/shared';
import {
  type AtsAdapter,
  fillMatchingInputs,
  findOpenTextareas,
  insertAnswerIntoTextarea,
} from './generic';

export const greenhouseAdapter: AtsAdapter = {
  name: 'greenhouse',
  matches: (hostname) =>
    hostname.includes('boards.greenhouse.io') ||
    hostname.includes('job-boards.greenhouse.io'),
  scanJob: () => {
    const title =
      document.querySelector('h1.app-title, h1')?.textContent?.trim() ||
      document.title;
    const company =
      document.querySelector('.company-name')?.textContent?.trim() ||
      window.location.pathname.split('/').filter(Boolean)[0] ||
      'Greenhouse Company';
    const jdNode =
      document.querySelector('#content, .job__description, main') ?? document.body;
    return {
      atsType: 'greenhouse',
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
      { query: '#first_name, input[name="first_name"]', value: firstName },
      { query: '#last_name, input[name="last_name"]', value: lastName },
      { query: '#email, input[type="email"]', value: profile.basics.email },
      { query: '#phone, input[type="tel"]', value: profile.basics.phone },
      { query: 'input[autocomplete="address-level2"], input[name*="location" i]', value: profile.basics.location },
      { query: 'input[name*="linkedin" i], input[aria-label*="linkedin" i]', value: profile.basics.linkedin },
      { query: 'input[name*="github" i], input[aria-label*="github" i]', value: profile.basics.github },
      { query: 'input[name*="portfolio" i], input[name*="website" i]', value: profile.basics.portfolio },
    ]);
  },
  insertAnswer: insertAnswerIntoTextarea,
};
