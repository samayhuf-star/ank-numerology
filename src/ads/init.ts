import { Platform } from 'react-native';
import { mayRequestAds, needsNonPersonalized } from '../logic/adGate';

let started = false;
let ready = false;
let settled = false;
let nonPersonalized = true;
const waiters: ((ok: boolean) => void)[] = [];

function notifyReady(ok: boolean): void {
  ready = ok;
  settled = true;
  while (waiters.length) waiters.shift()?.(ok);
}

/** Whether Mobile Ads finished consent + initialize and may load creatives. */
export function areAdsReady(): boolean {
  return ready;
}

export function waitForAdsReady(): Promise<boolean> {
  if (ready) return Promise.resolve(true);
  // Already failed or not allowed: answer now, so a button waiting for an ad does not hang.
  if (settled || Platform.OS === 'web') return Promise.resolve(false);
  return new Promise((resolve) => waiters.push(resolve));
}

/** Prefer non-personalized inventory when ATT/UMP consent is denied. */
export function preferNonPersonalizedAds(): boolean {
  return nonPersonalized;
}

/**
 * Gather UMP consent, request App Tracking Transparency on iOS, then
 * initialize the Google Mobile Ads SDK. Safe to call once from app start.
 * No-ops on web / when the native module is missing.
 */
export function initAds(): void {
  if (started || Platform.OS === 'web') return;
  started = true;
  settled = false;
  void (async () => {
    try {
      const ads = await import('react-native-google-mobile-ads');
      const { AdsConsent } = ads;
      const mobileAds = ads.default;

      try {
        await AdsConsent.gatherConsent();
      } catch {
        /* a choice from an earlier launch may still allow ads; checked next */
      }

      const consent = await AdsConsent.getConsentInfo().catch(() => null);
      if (!mayRequestAds(consent)) {
        // Usually offline or consent still needed. Allow another try on the next foreground.
        started = false;
        notifyReady(false);
        return;
      }

      let attGranted = Platform.OS !== 'ios';
      if (Platform.OS === 'ios') {
        try {
          const tracking = await import('expo-tracking-transparency');
          const { status } = await tracking.requestTrackingPermissionsAsync();
          attGranted = status === 'granted';
        } catch {
          attGranted = false;
        }
      }

      let gdprApplies = false;
      let personalisedChosen = false;
      try {
        gdprApplies = await AdsConsent.getGdprApplies();
        if (gdprApplies) personalisedChosen = (await AdsConsent.getUserChoices()).selectPersonalisedAds;
      } catch {
        gdprApplies = true;
      }
      nonPersonalized = needsNonPersonalized({ attGranted, gdprApplies, personalisedChosen });

      await mobileAds().setRequestConfiguration({
        tagForChildDirectedTreatment: false,
        tagForUnderAgeOfConsent: false,
      });
      await mobileAds().initialize();
      notifyReady(true);
    } catch {
      started = false;
      notifyReady(false);
    }
  })();
}
