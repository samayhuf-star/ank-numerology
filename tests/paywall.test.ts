import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BENEFITS, FALLBACK_AMOUNTS, PAYWALL_CLOSE_DELAY_MS, canOfferLifetime, offersForVariant, defaultPlan, fallbackOffers, headlineFor, offersFromStore, paywallStepAfter, planCta, proFeatureRoute, savingsLabel, shouldPresentAha, trialFromIntro,
} from '../src/logic/paywall.ts';

const access = { pro: false, reportForProfile: false, profileCount: 1 };

test('benefits step continues to pricing, and close leaves', () => {
  assert.equal(paywallStepAfter('benefits', 'continue'), 'pricing');
  assert.equal(paywallStepAfter('pricing', 'back'), 'benefits');
  assert.equal(paywallStepAfter('benefits', 'close'), 'dismiss');
  assert.equal(paywallStepAfter('pricing', 'close'), 'dismiss');
  assert.deepEqual(BENEFITS.map((b) => b.title), [
    'Unlimited family profiles', 'Full 12-month forecast', 'Name checker & best days', 'Household grid & daily practice',
  ]);
});

test('yearly is the default Best Value plan, with fallback prices only when the store is empty', () => {
  const offline = fallbackOffers();
  assert.equal(defaultPlan(offline), 'annual');
  assert.equal(offline[0].key, 'annual');
  assert.equal(offline[0].bestValue, true);
  assert.equal(offline[0].price, '$29.99');
  assert.equal(offline.find((p) => p.key === 'weekly')?.price, '$2.99');
  assert.equal(offline.find((p) => p.key === 'monthly')?.price, '$5.99');
  assert.equal(offline.find((p) => p.key === 'lifetime')?.price, '$39.99');
  assert.equal(offline.find((p) => p.key === 'weekly')?.trialLabel, '7-day free trial');
  assert.equal(offline[0].hasTrial, true);
  assert.equal(offline.find((p) => p.key === 'monthly')?.trialLabel, '7-day free trial');
  assert.equal(offline[0].savings, savingsLabel(FALLBACK_AMOUNTS.annual, FALLBACK_AMOUNTS.weekly));
  assert.match(offline[0].savings ?? '', /^Save \d+%$/);
});

test('live store prices replace fallbacks and keep yearly pre-selected', () => {
  const live = offersFromStore([
    { key: 'weekly', label: 'Weekly', price: '₹149', amount: 149, intro: { price: 0, periodUnit: 'DAY', periodNumberOfUnits: 7 } },
    { key: 'monthly', label: 'Monthly', price: '₹299', amount: 299, intro: null },
    { key: 'annual', label: 'Yearly', price: '₹1,499', amount: 1499, intro: null },
    { key: 'lifetime', label: 'Lifetime', price: '₹4,999', amount: 4999, intro: null },
  ]);
  assert.deepEqual(live.map((p) => p.key), ['annual', 'weekly', 'monthly', 'lifetime']);
  assert.equal(defaultPlan(live), 'annual');
  assert.equal(live[0].price, '₹1,499');
  assert.equal(live[0].bestValue, true);
  assert.equal(live[0].savings, savingsLabel(1499, 149));
  assert.equal(live.find((p) => p.key === 'weekly')?.trialLabel, '7-day free trial');
  assert.equal(live.find((p) => p.key === 'monthly')?.hasTrial, false);
  assert.equal(offersFromStore([]).map((p) => p.price).join(','), '$29.99,$2.99,$5.99,$39.99');
});

test('the primary CTA names the free trial only when the selected plan has one', () => {
  assert.equal(planCta(undefined, false), 'Loading plans');
  assert.equal(planCta({ key: 'weekly', hasTrial: true }, true), 'Start Free Trial');
  assert.equal(planCta({ key: 'annual', hasTrial: false }, true), 'Subscribe yearly');
  assert.equal(planCta({ key: 'monthly', hasTrial: false }, true), 'Subscribe monthly');
  assert.equal(planCta({ key: 'lifetime', hasTrial: false }, true), 'Buy Lifetime');
  assert.deepEqual(trialFromIntro({ price: 0, periodUnit: 'DAY', periodNumberOfUnits: 7 }), { hasTrial: true, trialLabel: '7-day free trial' });
  assert.equal(trialFromIntro({ price: 1, periodUnit: 'DAY', periodNumberOfUnits: 7 }).hasTrial, false);
  assert.equal(trialFromIntro(null).hasTrial, false);
});

test('the first grid offers Ank Pro once, and locked features route to a reason', () => {
  assert.equal(shouldPresentAha({ pro: false, seen: false }), true);
  assert.equal(shouldPresentAha({ pro: false, seen: true }), false);
  assert.equal(shouldPresentAha({ pro: true, seen: false }), false);
  assert.equal(proFeatureRoute('second-profile', access), '/paywall?reason=profiles');
  assert.equal(proFeatureRoute('second-profile', { ...access, profileCount: 0 }), null);
  assert.equal(proFeatureRoute('forecast', access), '/paywall?reason=forecast');
  assert.equal(proFeatureRoute('forecast', { ...access, reportForProfile: true }), null);
  assert.equal(proFeatureRoute('names', access), '/paywall?reason=names');
  assert.equal(proFeatureRoute('names', { ...access, pro: true }), null);
  assert.equal(proFeatureRoute('best-days', access), '/paywall?reason=days');
  assert.equal(proFeatureRoute('best-days', { ...access, pro: true }), null);
  assert.match(headlineFor('aha').title, /grid/i);
  assert.doesNotMatch(JSON.stringify(BENEFITS) + headlineFor('days').body, /artificial intelligence|\bAI\b|diagnos|medical advice/i);
});

test('main paywall drops Lifetime; Lifetime is a Settings upgrade for subscribers only', () => {
  const all = fallbackOffers();
  assert.deepEqual(offersForVariant(all, 'main').map((o) => o.key), ['annual', 'weekly', 'monthly']);
  assert.deepEqual(offersForVariant(all, 'lifetime').map((o) => o.key), ['lifetime']);
  assert.equal(canOfferLifetime({ pro: true }), true);
  assert.equal(canOfferLifetime({ pro: true, lifetime: true }), false);
  assert.equal(canOfferLifetime({ pro: false }), false);
  assert.equal(PAYWALL_CLOSE_DELAY_MS, 3000);
  assert.match(headlineFor('intro').title, /reading/);
});
