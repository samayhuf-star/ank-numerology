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
import { syncEntitlements } from './purchases';
import { mergeEntitlements } from '../logic/entitlements';
import type { State } from '../store';

type SetState = (p: Partial<State> | ((s: State) => Partial<State>)) => Promise<boolean>;

async function preselectLifetimeParam(): Promise<string> {
  const trial = await getLifetimeTrialStatus();
  if (!trial.expired) return '';
  return '&select=lifetime';
}

/** Daily re-prompt on open (no action increment). Resolves to true when a paywall was opened, so no ad is shown on top of it. */
type PaywallRouter = { push: (href: string) => void };

export async function checkDailyPaywallOnOpen(s: State, set: SetState, router: PaywallRouter): Promise<boolean> {
  if (!s.loaded || !s.onboarded) return false;
  const snapshot = await reconcileProState(s, set);
  if (!snapshot || snapshot.ent.pro) return false;
  const today = daysIndex(new Date());
  if (!dailyPaywallDue(snapshot, today)) return false;
  markAutomaticPaywallShown();
  await set(patchAfterAutomaticPaywall(today));
  const extra = await preselectLifetimeParam();
  router.push(`/paywall?placement=daily${extra}`);
  return true;
}

/**
 * Record a key action and maybe show the usage-based paywall (at most once per session).
 */
export async function recordKeyActionAndMaybePaywall(s: State, set: SetState, router: PaywallRouter): Promise<boolean> {
  if (!s.loaded || !s.onboarded) return false;
  const snapshot = await reconcileProState(s, set);
  if (!snapshot || snapshot.ent.pro) return false;
  const today = daysIndex(new Date());
  if (dailyPaywallDue(snapshot, today)) {
    markAutomaticPaywallShown();
    await set(patchAfterAutomaticPaywall(today));
    const extra = await preselectLifetimeParam();
    router.push(`/paywall?placement=daily${extra}`);
    return true;
  }
  const next = nextActionCount(snapshot.actionsSincePaywall);
  await set({ actionsSincePaywall: next });
  const afterAction = { ...snapshot, actionsSincePaywall: next };
  if (!usagePaywallDue(afterAction)) return false;
  markAutomaticPaywallShown();
  await set(patchAfterAutomaticPaywall(today));
  const extra = await preselectLifetimeParam();
  router.push(`/paywall?placement=usage${extra}`);
  return true;
}

/** Ask the store before any automatic paywall, so someone who already pays never sees one. */
async function reconcileProState(s: State, set: SetState): Promise<State | null> {
  const answer = await syncEntitlements(set);
  // No answer: do not interrupt someone who may already pay, with a paywall that has no prices to show.
  if (answer.pro === null) return null;
  return { ...s, ent: mergeEntitlements(s.ent, answer) };
}

export function paywallActionThreshold() {
  return CONFIG.paywallEveryNActions;
}