/** Ank Pro plans. Trial length is fixed here so paywall copy cannot drift to a 3-day intro or no trial. */
export const SUBSCRIPTION_TRIAL_DAYS = 7;

export type ProPlanKey = 'weekly' | 'monthly' | 'annual' | 'lifetime';

export type PlanSpec = {
  key: ProPlanKey;
  label: string;
  /** RevenueCat predefined package type. */
  packageType: 'WEEKLY' | 'MONTHLY' | 'ANNUAL' | 'LIFETIME';
  /** App Store / Play product id in the "default" offering. */
  productId: string;
  /** Extra identifier fragment used when the dashboard package type is custom. */
  productIncludes: string;
  periodLabel: string;
  fallbackPrice: string;
  /** 0 for the lifetime purchase. Subscriptions are always SUBSCRIPTION_TRIAL_DAYS. */
  trialDays: number;
};

export const PRO_PLAN_SPECS: readonly PlanSpec[] = [
  { key: 'weekly', label: 'Weekly', packageType: 'WEEKLY', productId: 'ank_pro_weekly', productIncludes: 'weekly', periodLabel: 'per week', fallbackPrice: '$2.99', trialDays: SUBSCRIPTION_TRIAL_DAYS },
  { key: 'monthly', label: 'Monthly', packageType: 'MONTHLY', productId: 'ank_pro_monthly', productIncludes: 'monthly', periodLabel: 'per month', fallbackPrice: '$5.99', trialDays: SUBSCRIPTION_TRIAL_DAYS },
  { key: 'annual', label: 'Yearly', packageType: 'ANNUAL', productId: 'ank_pro_yearly', productIncludes: 'year', periodLabel: 'per year', fallbackPrice: '$29.99', trialDays: SUBSCRIPTION_TRIAL_DAYS },
  { key: 'lifetime', label: 'Lifetime', packageType: 'LIFETIME', productId: 'ank_pro_lifetime', productIncludes: 'lifetime', periodLabel: 'one-time, yours forever', fallbackPrice: '$39.99', trialDays: 0 },
];

export type StorePackage = {
  packageType: string;
  identifier: string;
  priceString: string;
  /** Ignored on purpose. Trial copy does not follow the store intro period. */
  introDays?: number;
};

export type DisplayPlan = {
  key: ProPlanKey;
  label: string;
  periodLabel: string;
  priceString: string;
  trialDays: number;
  hasPackage: boolean;
};

export function fallbackPrice(key: ProPlanKey): string {
  const spec = PRO_PLAN_SPECS.find((p) => p.key === key);
  if (!spec) throw new Error(`Unknown plan ${key}`);
  return spec.fallbackPrice;
}

export function matchPlanPackage<T extends StorePackage>(packages: readonly T[] | null | undefined, spec: PlanSpec): T | undefined {
  if (!packages?.length) return undefined;
  const byType = packages.find((p) => p.packageType === spec.packageType);
  if (byType) return byType;
  return packages.find((p) => {
    const id = p.identifier.toLowerCase();
    return id === spec.productId || id.includes(spec.productId) || id.includes(spec.productIncludes);
  });
}

function priceOrFallback(price: string | undefined, fallback: string): string {
  const trimmed = price?.trim();
  return trimmed ? trimmed : fallback;
}

/** Live store prices when a package matches, otherwise the USD fallback. Trial length always comes from the spec. */
export function plansFromStore(packages: readonly StorePackage[] | null | undefined): DisplayPlan[] {
  return PRO_PLAN_SPECS.map((spec) => {
    const pkg = matchPlanPackage(packages, spec);
    return {
      key: spec.key,
      label: spec.label,
      periodLabel: spec.periodLabel,
      priceString: priceOrFallback(pkg?.priceString, spec.fallbackPrice),
      trialDays: spec.trialDays,
      hasPackage: !!pkg,
    };
  });
}

export function planDetail(plan: Pick<DisplayPlan, 'periodLabel' | 'trialDays' | 'priceString'>): string {
  if (plan.trialDays > 0) return `${plan.periodLabel} · ${plan.trialDays}-day free trial, then ${plan.priceString}`;
  return plan.periodLabel;
}

/** First line under the plans, specific to the plan the user is about to buy. */
export function trialLead(plan: Pick<DisplayPlan, 'label' | 'trialDays' | 'priceString' | 'periodLabel'>): string {
  if (plan.trialDays > 0) return `${plan.trialDays}-day free trial, then ${plan.priceString} ${plan.periodLabel}.`;
  return `${plan.label} is ${plan.priceString}, charged once. It does not renew and does not include a free trial.`;
}

/** Standing auto-renewal terms for the three subscriptions. Lifetime is called out as separate. */
export function autoRenewDisclosure(): string {
  return 'Weekly, Monthly, and Yearly Ank Pro plans are auto-renewable subscriptions. Each includes a 7-day free trial. After the trial, the selected plan renews automatically at the price shown unless you cancel at least 24 hours before the trial or the current period ends. Payment is charged to your Apple ID account at confirmation of purchase and again within 24 hours before each renewal. You can manage or cancel subscriptions in your App Store account settings after purchase. Any unused portion of a free trial is forfeited when you purchase a subscription. Lifetime is a separate one-time purchase and does not renew.';
}

/** Non-Pro users see the paywall before the free reading. Pro users skip it. */
export function postOnboardingHref(isPro: boolean): '/result' | '/paywall?entry=onboarding' {
  return isPro ? '/result' : '/paywall?entry=onboarding';
}

export function normalizeEntry(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export type PaywallExit = { kind: 'replace'; href: '/result' | '/(tabs)/today' } | { kind: 'back' };

/** Closing the post-onboarding paywall continues into the free reading, not back into onboarding. */
export function paywallExit(entry: string | undefined, canGoBack: boolean): PaywallExit {
  if (entry === 'onboarding') return { kind: 'replace', href: '/result' };
  if (canGoBack) return { kind: 'back' };
  return { kind: 'replace', href: '/(tabs)/today' };
}
