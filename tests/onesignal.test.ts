import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const APP_ID = '6d429b65-b452-457f-82c8-f42e439570c7';

test('OneSignal SDK, plugin, and App ID stay wired', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.ok(pkg.dependencies['react-native-onesignal']);
  assert.ok(pkg.dependencies['onesignal-expo-plugin']);

  const app = JSON.parse(readFileSync('app.json', 'utf8'));
  const plugin = app.expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'onesignal-expo-plugin');
  assert.ok(plugin, 'onesignal-expo-plugin missing from app.json');
  assert.equal(plugin[1].mode, 'production');
  assert.equal(plugin[1].disableLocation, true);

  const eas = JSON.parse(readFileSync('eas.json', 'utf8'));
  assert.equal(eas.build.production.env.EXPO_PUBLIC_ONESIGNAL_APP_ID, APP_ID);

  const push = readFileSync('src/services/push.ts', 'utf8');
  assert.match(push, /EXPO_PUBLIC_ONESIGNAL_APP_ID/);
  assert.match(push, /OneSignal\.setConsentRequired\(true\)/);
  assert.match(push, /OneSignal\.initialize\(APP_ID\)/);
  assert.match(push, /OneSignal\.setConsentGiven\(consent\)/);

  const layout = readFileSync('src/app/_layout.tsx', 'utf8');
  assert.match(layout, /initPush\(s\.notif\.tips === 'yes'\)/);
  const onboarding = readFileSync('src/app/onboarding.tsx', 'utf8');
  assert.match(onboarding, /setPushConsent\(tips === 'yes'\)/);
});
