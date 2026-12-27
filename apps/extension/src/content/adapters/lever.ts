import type { MasterProfile } from '@fresher-ats/shared';
import {
  type AtsAdapter,
  fillMatchingInputs,
  findOpenTextareas,
  insertAnswerIntoTextarea,
} from './generic';

export const leverAdapter: AtsAdapter = {
  name: 'lever',
  matches: (hostname) => hostname.includes('jobs.lever.co'),
  scanJob: () => {
    const title =
      document.querySelector('.posting-headline h2, h1, h2')?.textContent?.trim() ||
      document.title;
    const company =
      window.location.pathname.split('/').filter(Boolean)[0] || 'Lever Company';
    const jdNode =
      document.querySelector('.posting-page, .content, main') ?? document.body;
    return {
      atsType: 'lever',
      title,
      company,
      jdText: (jdNode.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 12000),
      url: window.location.href,
      detectedQuestions: findOpenTextareas(),
    };
  },
  autofill: (profile: MasterProfile) =>
    fillMatchingInputs(profile, [
      { query: 'input[name="name"]', value: profile.basics.fullName },
      { query: 'input[name="email"]', value: profile.basics.email },
      { query: 'input[name="phone"]', value: profile.basics.phone },
      { query: 'input[name="location"]', value: profile.basics.location },
      { query: 'input[name="urls[LinkedIn]"]', value: profile.basics.linkedin },
      { query: 'input[name="urls[GitHub]"]', value: profile.basics.github },
      { query: 'input[name="urls[Portfolio]"]', value: profile.basics.portfolio },
      { query: 'input[name="org"]', value: profile.experience[0]?.company },
    ]),
  insertAnswer: insertAnswerIntoTextarea,
};
