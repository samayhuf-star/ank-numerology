import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ads = readFileSync(new URL('../src/ads.tsx', import.meta.url), 'utf8');
const cfg = readFileSync(new URL('../app.config.js', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../src/app/_layout.tsx', import.meta.url), 'utf8');
const settings = readFileSync(new URL('../src/app/settings.tsx', import.meta.url), 'utf8');
const store = readFileSync(new URL('../src/store/index.tsx', import.meta.url), 'utf8');

test('Android AdMob IDs are real units under the Krosz publisher (no Google test IDs in source)', () => {
  for (const id of ['~3200372119', '/6899943975', '/7460723310', '/2863430383', '/2885987829', '/6106726730']) assert.ok(ads.includes(id), id);
  assert.ok(ads.includes('ca-app-pub-1744216572388334'));
  assert.equal(ads.includes('3940256099942544'), false);
  assert.ok(cfg.includes('ca-app-pub-1744216572388334~3200372119'));
  assert.equal(cfg.includes('3940256099942544'), false);
});

test('Android is free with ads; real Pro (RevenueCat) stays and stops all ads; iOS state is untouched', () => {
  assert.ok(ads.includes("export const ANDROID_FREE_WITH_ADS = Platform.OS === 'android'"));
  assert.ok(ads.includes('export const shouldHideAds = (isPro: boolean): boolean => isPro;'));
  assert.ok(store.includes('ANDROID_FREE_WITH_ADS ? { ...s, ent: { pro: true, reportBuyer: true }'));
  assert.ok(store.includes('isPro: s.ent.pro'), 'ads follow the real entitlement, not the widened view');
  assert.ok(layout.includes('setAdsHidden(shouldHideAds(isPro))'));
  assert.ok(settings.includes("router.push('/paywall')"), 'Pro / restore stays reachable on Android');
});

test('AdMob plugin is skipped for iOS builds', () => {
  assert.ok(cfg.includes("EAS_BUILD_PLATFORM === 'ios'"));
});
