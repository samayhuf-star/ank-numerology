import { CONFIG } from '../config.ts';
import type { State } from '../store';

export type AutoPaywallPlacement = 'daily' | 'usage';

let shownThisSession = false;

export function resetPaywallSession() {
  shownThisSession = false;
}

export function paywallSessionShown() {
  return shownThisSession;
}

export function dailyPaywallDue(s: Pick<State, 'ent' | 'lastPaywallDay'>, today: number): boolean {
  if (s.ent.pro) return false;
  if (shownThisSession) return false;
  return s.lastPaywallDay !== today;
}

export function usagePaywallDue(s: Pick<State, 'ent' | 'actionsSincePaywall'>): boolean {
  if (s.ent.pro) return false;
  if (shownThisSession) return false;
  return (s.actionsSincePaywall ?? 0) >= CONFIG.paywallEveryNActions;
}

export function shouldShowAutomaticPaywall(s: Pick<State, 'ent' | 'lastPaywallDay' | 'actionsSincePaywall'>, today: number): AutoPaywallPlacement | null {
  if (dailyPaywallDue(s, today)) return 'daily';
  if (usagePaywallDue(s)) return 'usage';
  return null;
}

export function markAutomaticPaywallShown() {
  shownThisSession = true;
}

export function patchAfterAutomaticPaywall(today: number): Partial<State> {
  return { lastPaywallDay: today, actionsSincePaywall: 0 };
}

export function nextActionCount(current: number | undefined) {
  return (current ?? 0) + 1;
}