import { CONFIG } from '../config';
import { daysIndex } from '../engine/cycles';
import {
  dailyPaywallDue,
  markAutomaticPaywallShown,
  nextActionCount,
  patchAfterAutomaticPaywall,
  usagePaywallDue,
} from '../logic/paywallPrompt';
import { getLifetimeTrialStatus } from './lifetimeTrial';
import type { State } from '../store';

type SetState = (p: Partial<State> | ((s: State) => Partial<State>)) => Promise<boolean>;

async function preselectLifetimeParam(proFromStore: boolean): Promise<string> {
  const trial = await getLifetimeTrialStatus();
  if (trial.expired && !proFromStore) return '&select=lifetime';
  return '';
}

/** Daily re-prompt on cold open (no action increment). */
type PaywallRouter = { push: (href: string) => void };

export async function checkDailyPaywallOnOpen(s: State, set: SetState, router: PaywallRouter) {
  if (!s.loaded || !s.onboarded || s.ent.pro) return;
  const today = daysIndex(new Date());
  if (!dailyPaywallDue(s, today)) return;
  markAutomaticPaywallShown();
  await set(patchAfterAutomaticPaywall(today));
  const extra = await preselectLifetimeParam(s.ent.pro);
  router.push(`/paywall?placement=daily${extra}`);
}

/**
 * Record a key action and maybe show the usage-based paywall (at most once per session).
 */
export async function recordKeyActionAndMaybePaywall(s: State, set: SetState, router: PaywallRouter) {
  if (!s.loaded || !s.onboarded || s.ent.pro) return;
  const today = daysIndex(new Date());
  if (dailyPaywallDue(s, today)) {
    markAutomaticPaywallShown();
    await set(patchAfterAutomaticPaywall(today));
    const extra = await preselectLifetimeParam(s.ent.pro);
    router.push(`/paywall?placement=daily${extra}`);
    return;
  }
  const next = nextActionCount(s.actionsSincePaywall);
  await set({ actionsSincePaywall: next });
  const snapshot = { ...s, actionsSincePaywall: next };
  if (!usagePaywallDue(snapshot)) return;
  markAutomaticPaywallShown();
  await set(patchAfterAutomaticPaywall(today));
  const extra = await preselectLifetimeParam(s.ent.pro);
  router.push(`/paywall?placement=usage${extra}`);
}

export function paywallActionThreshold() {
  return CONFIG.paywallEveryNActions;
}