import { letterChars } from '../engine/numerology.ts';

// Pure onboarding step logic. The screen keeps ONE draft + ONE step in component state,
// so nothing is lost between steps. No React, no router, no store.

/** Number of onboarding screens (read by the autopilot panel). */
export const ONBOARDING_SCREENS = 9;

export const STEP = {
  welcome: 0, language: 1, name: 2, birth: 3, goal: 4, reminders: 5, loShu: 6, nameNumbers: 7, ready: 8,
} as const;
export const LAST_STEP = ONBOARDING_SCREENS - 1;

export const GOALS = ['career', 'love', 'money', 'name', 'curious'] as const;
export type Goal = (typeof GOALS)[number];

export type Draft = {
  name: string; d: string; m: string; y: string; lang: string; goal: string; reminders: boolean;
};
export type DraftAction =
  | { type: 'name'; value: string }
  | { type: 'date'; d?: string; m?: string; y?: string }
  | { type: 'lang'; value: string }
  | { type: 'goal'; value: string }
  | { type: 'reminders'; value: boolean }
  | { type: 'reset'; lang: string };

export function initialDraft(lang = 'en'): Draft {
  return { name: '', d: '', m: '', y: '', lang, goal: '', reminders: true };
}

export function draftReducer(draft: Draft, a: DraftAction): Draft {
  switch (a.type) {
    case 'name': return { ...draft, name: a.value };
    case 'date': return { ...draft, d: a.d ?? draft.d, m: a.m ?? draft.m, y: a.y ?? draft.y };
    case 'lang': return { ...draft, lang: a.value };
    // Tapping the chosen goal again clears it.
    case 'goal': return { ...draft, goal: draft.goal === a.value ? '' : a.value };
    case 'reminders': return { ...draft, reminders: a.value };
    case 'reset': return initialDraft(a.lang);
  }
}

function isRealDate(day: number, month: number, year: number): boolean {
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

export function parseDate(draft: Pick<Draft, 'd' | 'm' | 'y'>) {
  return { day: parseInt(draft.d, 10), month: parseInt(draft.m, 10), year: parseInt(draft.y, 10) };
}

export function isNameOk(name: string): boolean {
  return letterChars(name).length >= 2;
}

export function isDateOk(draft: Pick<Draft, 'd' | 'm' | 'y'>, nowYear = new Date().getFullYear(), now = new Date()): boolean {
  const { day, month, year } = parseDate(draft);
  return Number.isInteger(day) && Number.isInteger(month) && Number.isInteger(year)
    && isRealDate(day, month, year) && year >= 1900 && year <= nowYear
    && new Date(year, month - 1, day) <= now; // nobody is born later this year
}

/** Can the primary button leave this step? Only name and birth date can block. */
export function stepValid(step: number, draft: Draft, nowYear?: number): boolean {
  if (step === STEP.name) return isNameOk(draft.name);
  if (step === STEP.birth) return isDateOk(draft, nowYear);
  if (step === STEP.goal) return draft.goal !== '';
  return true;
}

/** Skip is offered only where leaving the answer empty is harmless. Never name or birth date. */
export function canSkip(step: number): boolean {
  return step === STEP.goal || step === STEP.reminders;
}
export function canGoBack(step: number): boolean {
  return step > 0;
}
export function nextStep(step: number): number {
  return Math.min(step + 1, LAST_STEP);
}
export function prevStep(step: number): number {
  return Math.max(step - 1, 0);
}
export function clampStep(n: number): number {
  return Number.isFinite(n) ? Math.min(Math.max(Math.trunc(n), 0), LAST_STEP) : 0;
}

/** The first step whose answer is missing or invalid, or null when the draft is complete. */
export function firstInvalidStep(draft: Draft, nowYear?: number): number | null {
  if (!isNameOk(draft.name)) return STEP.name;
  if (!isDateOk(draft, nowYear)) return STEP.birth;
  return null;
}
export function canFinish(draft: Draft, nowYear?: number): boolean {
  return firstInvalidStep(draft, nowYear) === null;
}

/** Final CTA: either complete, or say which step to jump back to. Never a silent no-op. */
export function finishResult(draft: Draft, nowYear?: number): { ok: true } | { ok: false; step: number } {
  const step = firstInvalidStep(draft, nowYear);
  return step === null ? { ok: true } : { ok: false, step };
}
