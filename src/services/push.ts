// OneSignal remote push for optional tips. Daily numbers stay local (expo-notifications).
// Consent is required before OneSignal sends or collects anything: the user opts in with
// "Name Report tips and offers" (onboarding or Settings); the choice lives in the app store (s.notif.tips).
import Constants from 'expo-constants';

// EAS env var wins; app.json extra.oneSignalAppId is the committed fallback.
const APP_ID = process.env.EXPO_PUBLIC_ONESIGNAL_APP_ID || (Constants.expoConfig?.extra?.oneSignalAppId as string | undefined);
let started = false;
let tail: Promise<void> = Promise.resolve();

export function initPush(consent: boolean) {
  if (!APP_ID) return;
  // Loaded on use and one call at a time, so a push failure can never stop the app and the last choice wins.
  tail = tail.then(async () => {
    const { OneSignal } = await import('react-native-onesignal');
    if (!started) { OneSignal.setConsentRequired(true); OneSignal.initialize(APP_ID); started = true; }
    OneSignal.setConsentGiven(consent);
  }).catch(() => { /* push is optional */ });
}

export const setPushConsent = (consent: boolean) => initPush(consent);
