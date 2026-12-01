import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRO_PLAN_SPECS,
  SUBSCRIPTION_TRIAL_DAYS,
  autoRenewDisclosure,
  fallbackPrice,
  paywallExit,
  planDetail,
  plansFromStore,
  postOnboardingHref,
  trialLead,
} from '../src/logic/paywall.ts';

const store = [
  { packageType: 'WEEKLY', identifier: 'ank_pro_weekly', priceString: '€2,99', introDays: 3 },
  { packageType: 'MONTHLY', identifier: 'ank_pro_monthly', priceString: '€5,99', introDays: 0 },
  { packageType: 'CUSTOM', identifier: 'ank_pro_yearly', priceString: '€29,99' },
  { packageType: 'LIFETIME', identifier: 'ank_pro_lifetime', priceString: '€39,99' },
];

test('four plans keep fallback prices and a 7-day trial on every subscription', () => {
  assert.deepEqual(PRO_PLAN_SPECS.map((p) => p.key), ['weekly', 'monthly', 'annual', 'lifetime']);
  assert.deepEqual(PRO_PLAN_SPECS.map((p) => p.fallbackPrice), ['$2.99', '$5.99', '$29.99', '$39.99']);
  assert.deepEqual(PRO_PLAN_SPECS.map((p) => p.productId), ['ank_pro_weekly', 'ank_pro_monthly', 'ank_pro_yearly', 'ank_pro_lifetime']);
  const subscriptions = PRO_PLAN_SPECS.filter((p) => p.key !== 'lifetime');
  assert.ok(subscriptions.every((p) => p.trialDays === SUBSCRIPTION_TRIAL_DAYS));
  assert.equal(PRO_PLAN_SPECS.find((p) => p.key === 'lifetime')!.trialDays, 0);
  assert.equal(fallbackPrice('weekly'), '$2.99');
  assert.equal(fallbackPrice('lifetime'), '$39.99');
});

test('missing offerings still show all four fallback prices and 7-day trial copy', () => {
  const plans = plansFromStore(null);
  assert.equal(plans.length, 4);
  assert.ok(plans.every((p) => !p.hasPackage));
  assert.deepEqual(plans.map((p) => p.priceString), ['$2.99', '$5.99', '$29.99', '$39.99']);
  for (const plan of plans.filter((p) => p.key !== 'lifetime')) {
    const detail = planDetail(plan);
    assert.match(detail, /7-day free trial/);
    assert.doesNotMatch(detail, /3-day/);
    assert.match(trialLead(plan), /^7-day free trial, then \$/);
  }
  const lifetime = plans.find((p) => p.key === 'lifetime')!;
  assert.equal(planDetail(lifetime), 'one-time, yours forever');
  assert.match(trialLead(lifetime), /does not include a free trial/);
  assert.doesNotMatch(trialLead(lifetime), /7-day free trial/);
});

test('live prices replace fallbacks and a 3-day or missing intro does not change the trial', () => {
  const plans = plansFromStore(store);
  assert.deepEqual(plans.map((p) => p.priceString), ['€2,99', '€5,99', '€29,99', '€39,99']);
  assert.ok(plans.every((p) => p.hasPackage));
  assert.equal(plans.find((p) => p.key === 'weekly')!.trialDays, 7);
  assert.equal(plans.find((p) => p.key === 'monthly')!.trialDays, 7);
  assert.equal(plans.find((p) => p.key === 'annual')!.trialDays, 7);
  assert.match(planDetail(plans.find((p) => p.key === 'monthly')!), /7-day free trial, then €5,99/);
  assert.doesNotMatch(planDetail(plans[0]), /3-day|0-day/);
});

test('a blank store price falls back, and copy makes no AI or medical claim', () => {
  const [weekly] = plansFromStore([{ packageType: 'WEEKLY', identifier: 'ank_pro_weekly', priceString: '   ' }]);
  assert.equal(weekly.priceString, '$2.99');
  assert.equal(weekly.hasPackage, true);
  const copy = [planDetail(weekly), trialLead(weekly), autoRenewDisclosure()].join(' ');
  assert.match(autoRenewDisclosure(), /7-day free trial/);
  assert.match(autoRenewDisclosure(), /renews automatically/);
  assert.match(autoRenewDisclosure(), /24 hours/);
  assert.match(autoRenewDisclosure(), /Apple ID/);
  assert.doesNotMatch(copy, /3-day|artificial|medical|diagnos/i);
  assert.doesNotMatch(copy, /\bAI\b/);
});

test('non-Pro onboarding opens the paywall, and closing it continues into the reading', () => {
  assert.equal(postOnboardingHref(false), '/paywall?entry=onboarding');
  assert.equal(postOnboardingHref(true), '/result');
  assert.deepEqual(paywallExit('onboarding', true), { kind: 'replace', href: '/result' });
  assert.deepEqual(paywallExit(undefined, true), { kind: 'back' });
  assert.deepEqual(paywallExit(undefined, false), { kind: 'replace', href: '/(tabs)/today' });
});
