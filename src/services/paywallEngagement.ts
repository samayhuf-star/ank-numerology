import { ANDROID_FREE_WITH_ADS } from '../androidFree';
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
import { hasStoreKitPro } from './purchases';
import type { State } from '../store';

type SetState = (p: Partial<State> | ((s: State) => Partial<State>)) => Promise<boolean>;

async function preselectLifetimeParam(): Promise<string> {
  const trial = await getLifetimeTrialStatus();
  if (!trial.expired) return '';
  if (await hasStoreKitPro()) return '';
  return '&select=lifetime';
}

/** Daily re-prompt on cold open (no action increment). */
type PaywallRouter = { push: (href: string) => void };

export async function checkDailyPaywallOnOpen(s: State, set: SetState, router: PaywallRouter) {
  if (ANDROID_FREE_WITH_ADS) return;
  if (!s.loaded || !s.onboarded) return;
  const snapshot = await reconcileProState(s, set);
  if (snapshot.ent.pro) return;
  const today = daysIndex(new Date());
  if (!dailyPaywallDue(snapshot, today)) return;
  markAutomaticPaywallShown();
  await set(patchAfterAutomaticPaywall(today));
  const extra = await preselectLifetimeParam();
  router.push(`/paywall?placement=daily${extra}`);
}

/**
 * Record a key action and maybe show the usage-based paywall (at most once per session).
 */
export async function recordKeyActionAndMaybePaywall(s: State, set: SetState, router: PaywallRouter) {
  if (ANDROID_FREE_WITH_ADS) return;
  if (!s.loaded || !s.onboarded) return;
  const snapshot = await reconcileProState(s, set);
  if (snapshot.ent.pro) return;
  const today = daysIndex(new Date());
  if (dailyPaywallDue(snapshot, today)) {
    markAutomaticPaywallShown();
    await set(patchAfterAutomaticPaywall(today));
    const extra = await preselectLifetimeParam();
    router.push(`/paywall?placement=daily${extra}`);
    return;
  }
  const next = nextActionCount(snapshot.actionsSincePaywall);
  await set({ actionsSincePaywall: next });
  const afterAction = { ...snapshot, actionsSincePaywall: next };
  if (!usagePaywallDue(afterAction)) return;
  markAutomaticPaywallShown();
  await set(patchAfterAutomaticPaywall(today));
  const extra = await preselectLifetimeParam();
  router.push(`/paywall?placement=usage${extra}`);
}

/** Reconcile saved `ent.pro` with StoreKit + app-side lifetime trial (trial expiry must drop Pro). */
async function effectiveProAccess(s: State): Promise<boolean> {
  if (!s.ent.pro) return false;
  const [storePro, trialPro] = await Promise.all([hasStoreKitPro(), getLifetimeTrialStatus().then((t) => t.active)]);
  return storePro || trialPro;
}

async function reconcileProState(s: State, set: SetState): Promise<State> {
  const pro = await effectiveProAccess(s);
  if (s.ent.pro === pro) return s;
  const ent = { ...s.ent, pro };
  await set({ ent });
  return { ...s, ent };
}

export function paywallActionThreshold() {
  return CONFIG.paywallEveryNActions;
}