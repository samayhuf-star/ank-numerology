import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('Android AdMob IDs are the production Lo Shu Lab units (test IDs only under __DEV__)', () => {
  const admob = read('admob.config.js');
  assert.ok(admob.includes("androidAppId: 'ca-app-pub-1744216572388334~3200372119'"));
  const units = read('src/ads/units.android.ts');
  for (const id of ['/6899943975', '/7460723310', '/2863430383', '/2885987829', '/6106726730']) assert.ok(units.includes(id), id);
  assert.equal(units.includes('3940256099942544'), false);
  assert.ok(read('src/ads/remoteConfig.ts').includes('__DEV__'));
});

test('Android is 100% free: no paywall, Upgrade / Go Pro, See Pro plans or report purchase pitch', () => {
  assert.ok(read('src/androidFree.ts').includes("export const ANDROID_FREE_WITH_ADS = Platform.OS === 'android'"));
  assert.ok(read('src/app/paywall.tsx').includes('if (ANDROID_FREE_WITH_ADS) return <AndroidPaywallBypass />'));
  assert.ok(read('src/app/settings.tsx').includes('{!ANDROID_FREE_WITH_ADS && <Button kind="ghost" title="Upgrade / Go Pro"'));
  assert.ok(read('src/app/limit.tsx').includes('{!ANDROID_FREE_WITH_ADS && <Button kind="ghost" title="See Pro plans"'));
  assert.ok(read('src/components/Banner.tsx').includes('if (ANDROID_FREE_WITH_ADS || !active'));
  assert.ok(read('src/app/onboarding.tsx').includes('if (alreadyPro || ANDROID_FREE_WITH_ADS) router.replace'));
  assert.ok(read('src/logic/paywall.ts').includes('if (access.pro || ANDROID_FREE_WITH_ADS) return null;'));
  assert.ok(read('src/logic/entitlements.ts').includes('ANDROID_FREE_WITH_ADS || paidProfileIds.includes(profileId)'));
  assert.ok(read('src/app/_layout.tsx').includes("import '../androidFree';"));
});

test('AdMob plugin is skipped for iOS builds', () => {
  assert.ok(read('app.config.js').includes('EAS_BUILD_PLATFORM === \'ios\''));
});
