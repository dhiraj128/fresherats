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

export interface FilledFieldReport {
  label: string;
  valuePreview: string;
}

export type RemainingFieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'url'
  | 'number'
  | 'date'
  | 'select'
  | 'combobox'
  | 'textarea'
  | 'file'
  | 'checkbox'
  | 'radio';

export interface RemainingFieldReport {
  id: string;
  label: string;
  fieldType: RemainingFieldType;
  required: boolean;
}

export interface DomFormAudit {
  resumeAttached: boolean;
  resumeNote: string;
  filledFields: FilledFieldReport[];
  remainingFields: RemainingFieldReport[];
  totalVisibleControls: number;
}

// Tracks fields filled during the active autofill pass for real-time reporting + visual highlights
let activeAutofillLog: FilledFieldReport[] = [];
const auditedElementMap = new Map<string, HTMLElement>();
let nextFieldSeq = 0;

export function resetAutofillLog(): void {
  activeAutofillLog = [];
}

export function consumeAutofillLog(): FilledFieldReport[] {
  const snapshot = [...activeAutofillLog];
  activeAutofillLog = [];
  return snapshot;
}

/**
 * Briefly flashes a soft emerald or amber outline on a form element so the user
 * can visually track automated fills and manual focus handoffs without layout shift.
 */
export function flashElementHighlight(
  el: HTMLElement,
  tone: 'emerald' | 'amber',
  durationMs = 800
): void {
  const prevOutline = el.style.outline;
  const prevOffset = el.style.outlineOffset;
  const prevShadow = el.style.boxShadow;
  const prevTransition = el.style.transition;

  const color =
    tone === 'emerald' ? 'rgba(52, 211, 153, 0.92)' : 'rgba(251, 191, 36, 0.95)';
  const glow =
    tone === 'emerald' ? 'rgba(52, 211, 153, 0.24)' : 'rgba(251, 191, 36, 0.28)';

  el.style.transition = 'outline-color 180ms ease, box-shadow 180ms ease';
  el.style.outline = `2px solid ${color}`;
  el.style.outlineOffset = '2px';
  el.style.boxShadow = `0 0 0 4px ${glow}`;

  window.setTimeout(() => {
    el.style.outline = prevOutline;
    el.style.outlineOffset = prevOffset;
    el.style.boxShadow = prevShadow;
    el.style.transition = prevTransition;
  }, durationMs);
}

/**
 * Derives a clean human-readable label for any form element across all 7 ATS portals.
 */
export function deriveFieldLabel(el: HTMLElement): string {
  const clean = (raw: string) =>
    raw
      .replace(/\s+/g, ' ')
      .replace(/\*+\s*$/g, '')
      .replace(/\s*\(required\)\s*$/i, '')
      .trim()
      .slice(0, 90);

  if (el.id) {
    try {
      const explicit = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (explicit?.textContent?.trim()) return clean(explicit.textContent);
    } catch {
      // Malformed ID selector fallback
    }
  }

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const text = labelledBy
      .split(/\s+/)
      .map((refId) => document.getElementById(refId)?.textContent?.trim() || '')
      .filter(Boolean)
      .join(' ');
    if (text) return clean(text);
  }

  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel?.trim()) return clean(ariaLabel);

  // Fieldset legend is especially important for Workday radio/checkbox groups
  const fieldsetLegend = el.closest('fieldset')?.querySelector('legend')?.textContent;
  if (
    el instanceof HTMLInputElement &&
    (el.type === 'radio' || el.type === 'checkbox') &&
    fieldsetLegend?.trim()
  ) {
    return clean(fieldsetLegend);
  }

  const wrapper = el.closest(
    '[data-automation-id^="formField-"], .application-question, .field, .form-group, label'
  );
  if (wrapper) {
    const subLabel = wrapper.querySelector('label, [data-automation-id="fieldLabel"]');
    if (subLabel?.textContent?.trim()) return clean(subLabel.textContent);
    if (wrapper.tagName === 'LABEL' && wrapper.textContent?.trim()) {
      return clean(wrapper.textContent);
    }
  }

  const placeholder =
    el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
      ? el.placeholder
      : '';
  if (placeholder?.trim()) return clean(placeholder);

  const fallback = el.getAttribute('name') || el.id || el.getAttribute('data-automation-id') || '';
  if (fallback.trim()) {
    return clean(fallback.replace(/[_-]+/g, ' '));
  }

  return 'Application Field';
}

function isElementRequired(el: HTMLElement): boolean {
  if (
    (el instanceof HTMLInputElement ||
      el instanceof HTMLSelectElement ||
      el instanceof HTMLTextAreaElement) &&
    el.required
  ) {
    return true;
  }
  if (el.getAttribute('aria-required') === 'true') return true;
  if (el.getAttribute('data-required') === 'true') return true;

  if (el.id) {
    try {
      const explicit = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (explicit?.textContent && /(\*|\brequired\b)/i.test(explicit.textContent)) {
        return true;
      }
    } catch {
      // Ignore invalid selector
    }
  }

  const wrapper = el.closest(
    '[data-automation-id^="formField-"], .application-question, .field, .form-group, fieldset'
  );
  const labelNode = wrapper?.querySelector('label, legend, [data-automation-id="fieldLabel"]');
  if (labelNode?.textContent && /(\*|\brequired\b)/i.test(labelNode.textContent)) {
    return true;
  }
  return false;
}

function isElementVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  if (el.getAttribute('aria-hidden') === 'true') return false;

  // File inputs are frequently visually hidden behind styled dropzones in Workday/Greenhouse
  if (el instanceof HTMLInputElement && el.type === 'file') {
    const container = el.closest(
      '[data-automation-id="file-upload-drop-zone"], .dropzone, .field, .application-question, form'
    ) as HTMLElement | null;
    if (!container) return true;
    const cStyle = window.getComputedStyle(container);
    return cStyle.display !== 'none' && cStyle.visibility !== 'hidden';
  }

  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function assignStableFieldId(el: HTMLElement): string {
  let fid = el.getAttribute('data-fresherats-id');
  if (!fid) {
    fid = `fa-field-${nextFieldSeq++}`;
    el.setAttribute('data-fresherats-id', fid);
  }
  auditedElementMap.set(fid, el);
  return fid;
}

/**
 * Smoothly scrolls to a field flagged in "Remaining Fields — Your Turn", focuses it,
 * and flashes an amber highlight ring.
 */
export function focusAndHighlightFieldById(fieldId: string): boolean {
  const el =
    auditedElementMap.get(fieldId) ??
    document.querySelector<HTMLElement>(`[data-fresherats-id="${CSS.escape(fieldId)}"]`);
  if (!el) return false;

  const scrollTarget =
    el instanceof HTMLInputElement && el.type === 'file'
      ? (el.closest('[data-automation-id="file-upload-drop-zone"], .dropzone, .field, label') as HTMLElement | null) ?? el
      : el;

  scrollTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
  window.setTimeout(() => {
    try {
      el.focus({ preventScroll: true });
    } catch {
      // Focus best-effort for custom comboboxes / file inputs
    }
    flashElementHighlight(scrollTarget, 'amber', 1600);
  }, 240);
  return true;
}

/**
 * Audits all visible interactive form controls on the active tab after autofill completes.
 * Returns handled fields + remaining empty/manual fields sorted with required fields first.
 */
export function auditVisibleFormFields(
  resumeAttached: boolean,
  resumeNote: string,
  filledFields: FilledFieldReport[] = []
): DomFormAudit {
  const remainingFields: RemainingFieldReport[] = [];
  const seenRadioGroups = new Set<string>();
  const seenLabels = new Set<string>();
  let totalVisibleControls = 0;

  const selector =
    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]):not([type="search"]), select, textarea, [role="combobox"]';
  const elements = Array.from(document.querySelectorAll<HTMLElement>(selector));

  // Pre-compute whether any resume file input already holds a file
  const fileInputs = elements.filter(
    (el): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === 'file'
  );
  const anyFileInputHasFile = fileInputs.some((f) => Boolean(f.files && f.files.length > 0));
  const effectiveResumeAttached = resumeAttached || anyFileInputHasFile;

  let handledFileInput = false;

  for (const el of elements) {
    if (!isElementVisible(el)) continue;
    if (
      (el instanceof HTMLInputElement ||
        el instanceof HTMLSelectElement ||
        el instanceof HTMLTextAreaElement) &&
      el.disabled
    ) {
      continue;
    }

    totalVisibleControls += 1;
    const required = isElementRequired(el);
    const label = deriveFieldLabel(el);

    if (el instanceof HTMLInputElement) {
      const t = (el.type || 'text').toLowerCase();

      if (t === 'password') continue;

      if (t === 'file') {
        if (handledFileInput) continue;
        handledFileInput = true;
        if (effectiveResumeAttached) continue;
        remainingFields.push({
          id: assignStableFieldId(el),
          label: /resume|cv/i.test(label) ? label : 'Resume / CV Upload',
          fieldType: 'file',
          required: required || /resume|cv/i.test(label),
        });
        continue;
      }

      if (t === 'radio') {
        const gKey = el.name || label.toLowerCase();
        if (seenRadioGroups.has(gKey)) continue;
        seenRadioGroups.add(gKey);
        const group = el.name
          ? Array.from(
              document.querySelectorAll<HTMLInputElement>(
                `input[type="radio"][name="${CSS.escape(el.name)}"]`
              )
            )
          : [el];
        if (group.some((r) => r.checked)) continue;
        remainingFields.push({
          id: assignStableFieldId(el),
          label,
          fieldType: 'radio',
          required,
        });
        continue;
      }

      if (t === 'checkbox') {
        if (el.checked) continue;
        if (!required && /newsletter|updates|marketing/i.test(label)) continue;
        remainingFields.push({
          id: assignStableFieldId(el),
          label,
          fieldType: 'checkbox',
          required,
        });
        continue;
      }

      if (el.value.trim().length > 0) continue;

      const fieldType: RemainingFieldType =
        t === 'email' || t === 'tel' || t === 'url' || t === 'number' || t === 'date'
          ? t
          : 'text';
      const dedupeKey = `${fieldType}:${label.toLowerCase()}`;
      if (seenLabels.has(dedupeKey)) continue;
      seenLabels.add(dedupeKey);

      remainingFields.push({
        id: assignStableFieldId(el),
        label,
        fieldType,
        required,
      });
      continue;
    }

    if (el instanceof HTMLSelectElement) {
      const selectedText = el.options[el.selectedIndex]?.text?.trim() ?? '';
      const hasRealValue =
        el.value.trim() !== '' &&
        !/^(select|choose|please select|--)/i.test(selectedText);
      if (hasRealValue) continue;
      remainingFields.push({
        id: assignStableFieldId(el),
        label,
        fieldType: 'select',
        required,
      });
      continue;
    }

    if (el instanceof HTMLTextAreaElement) {
      if (el.value.trim().length > 0) continue;
      remainingFields.push({
        id: assignStableFieldId(el),
        label,
        fieldType: 'textarea',
        required,
      });
      continue;
    }

    // Custom ARIA combobox (Workday / Ashby / Greenhouse React-Select)
    if (el.getAttribute('role') === 'combobox') {
      const currentVal = (
        (el as HTMLInputElement).value ||
        el.textContent ||
        el.getAttribute('aria-valuetext') ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim();
      const empty =
        !currentVal || /^(select|select one|choose|please select|type to search|--)/i.test(currentVal);
      if (!empty) continue;
      const dedupeKey = `combobox:${label.toLowerCase()}`;
      if (seenLabels.has(dedupeKey)) continue;
      seenLabels.add(dedupeKey);
      remainingFields.push({
        id: assignStableFieldId(el),
        label,
        fieldType: 'combobox',
        required,
      });
    }
  }

  // Sort: required first, then file / textarea / select / combobox / other inputs
  const priority: Record<RemainingFieldType, number> = {
    file: 0,
    textarea: 1,
    select: 2,
    combobox: 3,
    radio: 4,
    checkbox: 5,
    email: 6,
    tel: 7,
    url: 8,
    text: 9,
    number: 10,
    date: 11,
  };

  remainingFields.sort((a, b) => {
    if (a.required !== b.required) return a.required ? -1 : 1;
    return priority[a.fieldType] - priority[b.fieldType];
  });

  const finalNote = effectiveResumeAttached
    ? resumeNote || 'Tailored 1-page ATS PDF attached cleanly.'
    : fileInputs.length > 0
      ? resumeNote || 'Site blocked programmatic file drop — use Download PDF below.'
      : 'No file upload field on this step — use Download PDF when prompted.';

  return {
    resumeAttached: effectiveResumeAttached,
    resumeNote: finalNote,
    filledFields,
    remainingFields: remainingFields.slice(0, 24),
    totalVisibleControls,
  };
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
  insertAnswer: (questionHint: string, answer: string, fieldId?: string) => boolean;
}

/**
 * Sets value using the native HTML prototype setter so React-controlled inputs
 * register updates cleanly, dispatches input/change/blur events, records the field
 * in the autofill audit log, and triggers a subtle staggered emerald outline highlight.
 */
export function setNativeValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  value: string,
  highlight = true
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

  const label = deriveFieldLabel(el);
  const trimmedPreview =
    value.length > 44 ? `${value.slice(0, 41)}...` : value;
  if (!activeAutofillLog.some((item) => item.label === label && item.valuePreview === trimmedPreview)) {
    activeAutofillLog.push({ label, valuePreview: trimmedPreview });
  }

  if (highlight) {
    const staggerMs = Math.min(activeAutofillLog.length - 1, 10) * 85;
    window.setTimeout(() => flashElementHighlight(el, 'emerald', 800), staggerMs);
  }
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

export function insertAnswerIntoTextarea(
  questionHint: string,
  answer: string,
  targetFieldId?: string
): boolean {
  let target: HTMLTextAreaElement | undefined | null = null;

  if (targetFieldId) {
    const cached =
      auditedElementMap.get(targetFieldId) ??
      document.querySelector<HTMLElement>(`[data-fresherats-id="${CSS.escape(targetFieldId)}"]`);
    if (cached instanceof HTMLTextAreaElement) {
      target = cached;
    }
  }

  if (!target) {
    const areas = Array.from(document.querySelectorAll('textarea'));
    const hintLower = questionHint.toLowerCase();
    target =
      areas.find((area) => {
        const labelEl =
          (area.id && document.querySelector(`label[for="${CSS.escape(area.id)}"]`)) ||
          area.closest('label') ||
          area.closest('.field, .application-question');
        const text = (labelEl?.textContent || area.placeholder || '').toLowerCase();
        return hintLower.length > 0 && text.includes(hintLower.slice(0, 24));
      }) ?? areas[0];
  }

  if (!target) return false;
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const ok = setNativeValue(target, answer, false);
  if (ok) {
    flashElementHighlight(target, 'emerald', 1100);
  }
  return ok;
}
