import test from 'node:test';
import assert from 'node:assert/strict';
import { fakes } from './nativeFakes.ts';
import { mayRequestAds, needsNonPersonalized } from '../src/logic/adGate.ts';

test('ads need a yes from the consent check, and choices count only where GDPR applies', () => {
  assert.equal(mayRequestAds(null), false);
  assert.equal(mayRequestAds({ canRequestAds: false }), false);
  assert.equal(mayRequestAds({ canRequestAds: true }), true);
  assert.equal(needsNonPersonalized({ attGranted: true, gdprApplies: false, personalisedChosen: false }), false);
  assert.equal(needsNonPersonalized({ attGranted: true, gdprApplies: true, personalisedChosen: false }), true);
  assert.equal(needsNonPersonalized({ attGranted: false, gdprApplies: false, personalisedChosen: true }), true);
});

test('without consent no ad starts, nothing hangs, and a later try works', async () => {
  let can = false; let started = 0;
  const consent = { gatherConsent: async () => { throw new Error('offline'); }, getConsentInfo: async () => ({ canRequestAds: can }), getGdprApplies: async () => false, getUserChoices: async () => ({ selectPersonalisedAds: false }) };
  fakes['react-native-google-mobile-ads'].AdsConsent = consent;
  fakes['react-native-google-mobile-ads'].default = () => ({ setRequestConfiguration: async () => {}, initialize: async () => { started++; } });
  const { initAds, waitForAdsReady } = await import('../src/ads/init.ts');
  const waiting = waitForAdsReady();
  initAds();
  assert.equal(await waiting, false);
  assert.equal(await waitForAdsReady(), false, 'asking after a failure answers at once');
  assert.equal(started, 0);
  can = true; const again = (initAds(), waitForAdsReady());
  assert.equal(await again, true); assert.equal(started, 1);
});
