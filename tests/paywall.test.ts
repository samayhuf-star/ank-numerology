import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BENEFITS, defaultPlan, headlineFor, offersFromStore, paywallStepAfter, planCta, proFeatureRoute, savingsLabel, shouldPresentAha, trialFromIntro,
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

test('no price, saving or trial is shown unless the store sent it', () => {
  assert.deepEqual(offersFromStore([]), []);
  const files = ['src/logic/paywall.ts', 'src/app/paywall.tsx', 'src/components/ReportBlocks.tsx', 'src/components/Banner.tsx', 'src/app/limit.tsx', 'src/app/name-report.tsx', 'src/app/result.tsx', 'src/engine/complete.ts', 'src/engine/nudges.ts', 'src/i18n/strings.ts'];
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /[$₹€£]\s?\d/, f);
});

test('live store prices are used and yearly is pre-selected', () => {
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
  assert.equal(live.find((p) => p.key === 'weekly')?.hasTrial, false);
  assert.equal(live.find((p) => p.key === 'monthly')?.hasTrial, false);
});

test('the primary CTA names the free trial only when the selected plan has one', () => {
  assert.equal(planCta(undefined, false), 'Loading plans');
  assert.equal(planCta({ key: 'weekly', hasTrial: true }, true), 'Start Free Trial');
  assert.equal(planCta({ key: 'annual', hasTrial: false }, true), 'Subscribe yearly');
  assert.equal(planCta({ key: 'monthly', hasTrial: false }, true), 'Subscribe monthly');
  assert.equal(planCta({ key: 'lifetime', hasTrial: false }, true), 'Buy Lifetime');
  assert.deepEqual(trialFromIntro({ price: 0, periodUnit: 'DAY', periodNumberOfUnits: 7 }), { hasTrial: true, trialLabel: '7-day free trial' });
  assert.equal(trialFromIntro({ price: 0, periodUnit: 'week', periodNumberOfUnits: 1 }).trialLabel, '7-day free trial');
  assert.equal(trialFromIntro({ price: 1, periodUnit: 'DAY', periodNumberOfUnits: 7 }).hasTrial, false);
  assert.equal(trialFromIntro(null).hasTrial, false);
});

test('the first grid offers Ank Pro once, and locked features route to a reason', () => {
  assert.equal(shouldPresentAha({ pro: false, seen: false }), true);
  assert.equal(shouldPresentAha({ pro: false, seen: true }), false);
  assert.equal(shouldPresentAha({ pro: true, seen: false }), false);
  assert.equal(proFeatureRoute('second-profile', access), '/paywall?placement=usage&reason=profiles');
  assert.equal(proFeatureRoute('second-profile', { ...access, profileCount: 0 }), null);
  assert.equal(proFeatureRoute('forecast', access), '/paywall?placement=usage&reason=forecast');
  assert.equal(proFeatureRoute('forecast', { ...access, reportForProfile: true }), null);
  assert.equal(proFeatureRoute('names', access), '/paywall?placement=usage&reason=names');
  assert.equal(proFeatureRoute('names', { ...access, pro: true }), null);
  assert.equal(proFeatureRoute('best-days', access), '/paywall?placement=usage&reason=days');
  assert.equal(proFeatureRoute('best-days', { ...access, pro: true }), null);
  assert.match(headlineFor('aha').title, /grid/i);
  assert.doesNotMatch(JSON.stringify(BENEFITS) + headlineFor('days').body, /artificial intelligence|\bAI\b|diagnos|medical advice/i);
});
