import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canOfferRewarded, canShowAppOpen, canShowFullscreenAd, canShowInterstitial,
  isRewardUnlockActive, shouldShowAds,
} from '../src/logic/adGate.ts';

const NOW = 10_000_000;
const base = { entitled: false, onboarding: false, paywallVisible: false, lastPaywallClosedAt: null, lastFullscreenAt: null, shownThisSession: 0, now: NOW };

test('subscribers never see ads', () => {
  assert.equal(shouldShowAds(true), false);
  assert.equal(canShowFullscreenAd({ ...base, entitled: true }), false);
  assert.equal(canOfferRewarded({ entitled: true, onboarding: false, paywallVisible: false }), false);
});
test('allowed when nothing blocks', () => assert.equal(canShowFullscreenAd(base), true));
test('max 1 full-screen ad per 3 minutes', () => {
  assert.equal(canShowFullscreenAd({ ...base, lastFullscreenAt: NOW - 179_000 }), false);
  assert.equal(canShowFullscreenAd({ ...base, lastFullscreenAt: NOW - 180_000 }), true);
});
test('max 3 per session', () => {
  assert.equal(canShowFullscreenAd({ ...base, shownThisSession: 2 }), true);
  assert.equal(canShowFullscreenAd({ ...base, shownThisSession: 3 }), false);
});
test('none during onboarding or while paywall visible', () => {
  assert.equal(canShowFullscreenAd({ ...base, onboarding: true }), false);
  assert.equal(canShowFullscreenAd({ ...base, paywallVisible: true }), false);
});
test('none within 60s after paywall closes', () => {
  assert.equal(canShowFullscreenAd({ ...base, lastPaywallClosedAt: NOW - 59_000 }), false);
  assert.equal(canShowFullscreenAd({ ...base, lastPaywallClosedAt: NOW - 60_000 }), true);
});
test('no app-open ad on first launch', () => {
  assert.equal(canShowAppOpen({ ...base, isFirstLaunch: true }), false);
  assert.equal(canShowAppOpen({ ...base, isFirstLaunch: false }), true);
});
test('no interstitial in first session', () => {
  assert.equal(canShowInterstitial({ entitled: false, isFirstSession: true, lastInterstitialAt: null, now: NOW }), false);
  assert.equal(canShowInterstitial({ entitled: false, isFirstSession: false, lastInterstitialAt: null, now: NOW }), true);
});
test('rewarded is opt-in, outside onboarding/paywall; unlock lasts 24h', () => {
  assert.equal(canOfferRewarded({ entitled: false, onboarding: true, paywallVisible: false }), false);
  assert.equal(canOfferRewarded({ entitled: false, onboarding: false, paywallVisible: false }), true);
  assert.equal(isRewardUnlockActive(NOW + 1, NOW), true);
  assert.equal(isRewardUnlockActive(NOW, NOW), false);
  assert.equal(isRewardUnlockActive(null, NOW), false);
});
