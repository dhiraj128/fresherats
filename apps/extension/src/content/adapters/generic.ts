import type { AtsType, MasterProfile } from '@fresher-ats/shared';

export interface ScannedJobInfo {
  atsType: AtsType | 'generic';
  title: string;
  company: string;
  jdText: string;
  url: string;
  detectedQuestions: string[];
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
