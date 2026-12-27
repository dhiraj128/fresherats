import type { AtsType, MasterProfile } from '@fresher-ats/shared';

export interface ScannedJobInfo {
  atsType: AtsType | 'generic';
  title: string;
  company: string;
  jdText: string;
  url: string;
  detectedQuestions: string[];
  isAuthGate?: boolean;
  fromCache?: boolean;
  hasFileInput?: boolean;
  hasFormFields?: boolean;
}

/**
 * Detects whether the current ATS step is a Create Account / Sign In gate
 * (common on Workday Step 1 before Autofill / My Information).
 */
export function detectAuthGate(): boolean {
  const url = window.location.href.toLowerCase();
  if (/\/(login|signin|sign-in|sign_in|create-account|register|auth)(\/|\?|$)/.test(url)) {
    return true;
  }

  const passwordInput = document.querySelector<HTMLInputElement>('input[type="password"]');
  const workdayAuth = document.querySelector(
    '[data-automation-id="signInForm"], [data-automation-id="createAccountForm"], [data-automation-id="signInContent"], [data-automation-id="createAccountSubmitButton"], [data-automation-id="signInSubmitButton"]'
  );
  if (workdayAuth) return true;

  if (passwordInput) {
    const visible = passwordInput.offsetParent !== null;
    if (visible) return true;
  }

  const headingText = Array.from(document.querySelectorAll('h1, h2, h3'))
    .map((el) => (el.textContent || '').trim().toLowerCase())
    .join(' | ');
  if (/(create account|sign in to your account|sign in|log in to apply|already have an account)/.test(headingText)) {
    const formCount = document.querySelectorAll('input[type="email"], input[type="password"], input[data-automation-id="email"]').length;
    if (formCount >= 1) return true;
  }

  return false;
}

export function detectFormCapabilities(): {
  hasFileInput: boolean;
  hasFormFields: boolean;
} {
  const hasFileInput = document.querySelectorAll('input[type="file"]').length > 0;
  const hasFormFields =
    document.querySelectorAll(
      'input[type="text"], input[type="email"], input[type="tel"], input:not([type]), textarea'
    ).length >= 2;
  return { hasFileInput, hasFormFields };
}

export interface AtsAdapter {
  name: AtsType | 'generic';
  matches: (hostname: string) => boolean;
  scanJob: () => ScannedJobInfo;
  autofill: (profile: MasterProfile) => number;
  insertAnswer: (questionHint: string, answer: string) => boolean;
}

/**
 * Sets value using the native HTML prototype setter so React-controlled inputs
 * register updates cleanly, then dispatches input/change/blur events.
 */
export function setNativeValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  value: string
): boolean {
  if (!value) return false;
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
  return true;
}

export function findOpenTextareas(): string[] {
  const areas = Array.from(document.querySelectorAll('textarea'));
  return areas
    .map((area) => {
      const labelEl =
        (area.id && document.querySelector(`label[for="${CSS.escape(area.id)}"]`)) ||
        area.closest('label') ||
        area.closest('.field, .application-question');
      const text = labelEl?.textContent?.trim() || area.placeholder || area.name || '';
      return text.replace(/\s+/g, ' ').slice(0, 180);
    })
    .filter((t) => t.length > 6)
    .slice(0, 8);
}

export function fillMatchingInputs(
  profile: MasterProfile,
  selectors: Array<{ query: string; value?: string }>
): number {
  let filled = 0;
  for (const { query, value } of selectors) {
    if (!value) continue;
    const el = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(query);
    if (el && setNativeValue(el, value)) {
      filled += 1;
    }
  }
  // Fill common semantic fallbacks using India defaults
  const allInputs = Array.from(
    document.querySelectorAll<HTMLInputElement>('input[type="text"], input:not([type])')
  );
  for (const input of allInputs) {
    if (input.value.trim()) continue;
    const hint = `${input.name} ${input.id} ${input.placeholder} ${
      input.getAttribute('aria-label') ?? ''
    }`.toLowerCase();
    if (/notice/.test(hint)) {
      if (setNativeValue(input, profile.autofillDefaults.noticePeriod)) filled += 1;
    } else if (/current.*ctc|current.*salary/.test(hint)) {
      if (setNativeValue(input, profile.autofillDefaults.currentCtc)) filled += 1;
    } else if (/expected.*ctc|expected.*salary|compensation/.test(hint)) {
      if (setNativeValue(input, profile.autofillDefaults.expectedCtc)) filled += 1;
    }
  }
  return filled;
}

export function insertAnswerIntoTextarea(questionHint: string, answer: string): boolean {
  const areas = Array.from(document.querySelectorAll('textarea'));
  const hintLower = questionHint.toLowerCase();
  const target =
    areas.find((area) => {
      const labelEl =
        (area.id && document.querySelector(`label[for="${CSS.escape(area.id)}"]`)) ||
        area.closest('label') ||
        area.closest('.field, .application-question');
      const text = (labelEl?.textContent || area.placeholder || '').toLowerCase();
      return text.includes(hintLower.slice(0, 24));
    }) ?? areas[0];
  if (!target) return false;
  return setNativeValue(target, answer);
}
