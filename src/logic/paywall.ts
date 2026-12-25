const ANDROID_FREE_WITH_ADS = (globalThis as { __ANDROID_FREE_WITH_ADS__?: boolean }).__ANDROID_FREE_WITH_ADS__ === true;
// Paywall steps, prices, and which locked actions open Ank Pro. Pure: no store, no RevenueCat.
export const PAYWALL_STEPS = ['benefits', 'pricing'] as const;
export type PaywallStep = (typeof PAYWALL_STEPS)[number];

export const BENEFITS = [
  { title: 'Unlimited family profiles', body: 'A birth chart for each person, kept on this device.' },
  { title: 'Full 12-month forecast', body: 'Every personal month of the year ahead, not only the next three.' },
  { title: 'Name checker & best days', body: 'Test a spelling, and see the days this month that suit a start.' },
  { title: 'Household grid & daily practice', body: 'Lo Shu grids for the household, plus the missing-number practice.' },
] as const;

export type PlanKey = 'weekly' | 'monthly' | 'annual' | 'lifetime';
export const PLAN_DISPLAY_ORDER: PlanKey[] = ['annual', 'weekly', 'monthly', 'lifetime'];

export type IntroOffer = { price: number; periodUnit: string; periodNumberOfUnits: number } | null;

export type PlanOffer = {
  key: PlanKey;
  label: string;
  price: string;
  period: string;
  hasTrial: boolean;
  trialLabel: string | null;
  bestValue: boolean;
  savings: string | null;
};

export type StorePlan = { key: PlanKey; label: string; price: string; amount: number; intro: IntroOffer };

const PERIOD: Record<PlanKey, string> = {
  weekly: 'per week', monthly: 'per month', annual: 'per year', lifetime: 'one-time, yours to keep',
};

/** Shown only when the store offering has not loaded. Live localized prices replace these. */
export const FALLBACK_AMOUNTS = { weekly: 2.99, monthly: 5.99, annual: 29.99, lifetime: 39.99 } as const;

export function trialFromIntro(intro: IntroOffer): { hasTrial: boolean; trialLabel: string | null } {
  if (!intro || intro.price !== 0 || intro.periodNumberOfUnits <= 0) return { hasTrial: false, trialLabel: null };
  const unit = intro.periodUnit.toLowerCase();
  const n = intro.periodNumberOfUnits;
  if (unit.startsWith('day') && n === 7) return { hasTrial: true, trialLabel: '7-day free trial' };
  const singular = n === 1 ? unit.replace(/s$/, '') : unit;
  return { hasTrial: true, trialLabel: `${n} ${singular} free trial` };
}

/** Percent saved by yearly versus paying weekly for 52 weeks. */
export function savingsLabel(annual: number, weekly: number): string | null {
  const full = weekly * 52;
  if (!(full > annual) || annual <= 0 || weekly <= 0) return null;
  const pct = Math.round((1 - annual / full) * 100);
  return pct >= 1 ? `Save ${pct}%` : null;
}

/** StoreKit intro trial applies to yearly only; lifetime uses an app-side trial (see paywall screen). */
export function trialForPlan(key: PlanKey, intro: IntroOffer): { hasTrial: boolean; trialLabel: string | null } {
  if (key !== 'annual') return { hasTrial: false, trialLabel: null };
  return trialFromIntro(intro);
}

export const LIFETIME_APP_TRIAL_LABEL = '7 days free, then $39.99 one-time';

export function lifetimePlanWithAppTrial(
  offers: PlanOffer[],
  options: { eligible: boolean },
): PlanOffer[] {
  if (!options.eligible) return offers;
  return offers.map((o) => (o.key === 'lifetime'
    ? { ...o, hasTrial: true, trialLabel: LIFETIME_APP_TRIAL_LABEL }
    : o));
}

export function fallbackOffers(): PlanOffer[] {
  const savings = savingsLabel(FALLBACK_AMOUNTS.annual, FALLBACK_AMOUNTS.weekly);
  return [
    { key: 'annual', label: 'Yearly', price: '$29.99', period: PERIOD.annual, hasTrial: true, trialLabel: '7-day free trial', bestValue: true, savings },
    { key: 'weekly', label: 'Weekly', price: '$2.99', period: PERIOD.weekly, hasTrial: false, trialLabel: null, bestValue: false, savings: null },
    { key: 'monthly', label: 'Monthly', price: '$5.99', period: PERIOD.monthly, hasTrial: false, trialLabel: null, bestValue: false, savings: null },
    { key: 'lifetime', label: 'Lifetime', price: '$39.99', period: PERIOD.lifetime, hasTrial: false, trialLabel: null, bestValue: false, savings: null },
  ];
}

export function offersFromStore(plans: StorePlan[]): PlanOffer[] {
  if (!plans.length) return fallbackOffers();
  const weekly = plans.find((p) => p.key === 'weekly')?.amount;
  const annual = plans.find((p) => p.key === 'annual')?.amount;
  const savings = weekly !== undefined && annual !== undefined ? savingsLabel(annual, weekly) : null;
  const byKey = new Map(plans.map((p) => [p.key, p]));
  return PLAN_DISPLAY_ORDER.flatMap((key) => {
    const plan = byKey.get(key);
    if (!plan) return [];
    const trial = trialForPlan(key, plan.intro);
    return [{
      key, label: plan.label, price: plan.price, period: PERIOD[key],
      hasTrial: trial.hasTrial, trialLabel: trial.trialLabel,
      bestValue: key === 'annual', savings: key === 'annual' ? savings : null,
    }];
  });
}

export function defaultPlan(offers: PlanOffer[]): PlanKey {
  return offers.some((o) => o.key === 'annual') ? 'annual' : (offers[0]?.key ?? 'annual');
}

export function planCta(offer: Pick<PlanOffer, 'key' | 'hasTrial'> | undefined, ready: boolean): string {
  if (!ready) return 'Loading plans';
  if (!offer) return 'See Pro plans';
  if (offer.key === 'lifetime' && offer.hasTrial) return 'Start 7-day free trial';
  if (offer.hasTrial) return 'Start Free Trial';
  if (offer.key === 'annual') return 'Subscribe yearly';
  if (offer.key === 'monthly') return 'Subscribe monthly';
  if (offer.key === 'weekly') return 'Subscribe weekly';
  return 'Buy Lifetime';
}

export function paywallStepAfter(step: PaywallStep, action: 'continue' | 'back' | 'close'): PaywallStep | 'dismiss' {
  if (action === 'close') return 'dismiss';
  if (step === 'benefits' && action === 'continue') return 'pricing';
  if (step === 'pricing' && action === 'back') return 'benefits';
  return step;
}

export function shouldPresentAha(input: { pro: boolean; seen: boolean }): boolean {
  if (ANDROID_FREE_WITH_ADS) return false;
  return !input.pro && !input.seen;
}

export type ProFeature = 'second-profile' | 'forecast' | 'names' | 'best-days';

export function proFeatureRoute(feature: ProFeature, access: { pro: boolean; reportForProfile: boolean; profileCount: number }): string | null {
  if (access.pro || ANDROID_FREE_WITH_ADS) return null;
  if (feature === 'second-profile') return access.profileCount >= 1 ? '/paywall?placement=usage&reason=profiles' : null;
  if (feature === 'forecast') return access.reportForProfile ? null : '/paywall?placement=usage&reason=forecast';
  if (feature === 'names') return access.reportForProfile ? null : '/paywall?placement=usage&reason=names';
  return '/paywall?placement=usage&reason=days';
}

export function headlineFor(reason: string | undefined): { title: string; body: string } {
  switch (reason) {
    case 'profiles': return { title: 'A chart for everyone at home', body: 'Ank Pro adds another profile without replacing the one you already keep.' };
    case 'forecast': return { title: 'The full year, month by month', body: 'Ank Pro opens all 12 personal months.' };
    case 'names': return { title: 'See what the name adds', body: 'Ank Pro unlocks the name checker for this profile.' };
    case 'days': return { title: 'Days that suit a start', body: 'Ank Pro marks the stronger days in the month ahead.' };
    case 'aha': return { title: 'Your grid is only the start', body: 'You have seen the first chart. Ank Pro opens the rest of the household reading.' };
    default: return { title: 'Ank Pro', body: 'The full chart, for the people you care about.' };
  }
}
