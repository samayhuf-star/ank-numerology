import Constants from 'expo-constants';

const firebaseEnabled = Constants.expoConfig?.extra?.firebaseEnabled === true;

type AnalyticsParams = Record<string, string | number | boolean>;

export async function logAnalyticsEvent(name: string, params?: AnalyticsParams) {
  if (!firebaseEnabled) return;
  try {
    const { getAnalytics, logEvent } = await import('@react-native-firebase/analytics');
    const analytics = getAnalytics();
    await logEvent(analytics, name as `${string}`, params);
  } catch {
    /* builds without native Firebase stay silent */
  }
}

export function logAppOpen() {
  return logAnalyticsEvent('app_open');
}

export function logOnboardingComplete() {
  return logAnalyticsEvent('onboarding_complete');
}

export type PaywallPlacement = 'post_onboarding' | 'daily' | 'usage' | 'settings';

export function logPaywallView(placement: PaywallPlacement) {
  return logAnalyticsEvent('paywall_view', { placement });
}

export function logTrialStart(productId: string) {
  return logAnalyticsEvent('trial_start', { product_id: productId });
}

export function logPurchaseAttempt(productId: string) {
  return logAnalyticsEvent('purchase_attempt', { product_id: productId });
}

export function logPurchaseSuccess(productId: string) {
  return logAnalyticsEvent('purchase_success', { product_id: productId });
}

export function logPurchaseFail(productId: string, reason?: string) {
  return logAnalyticsEvent('purchase_fail', {
    product_id: productId,
    ...(reason ? { reason: reason.slice(0, 100) } : {}),
  });
}

/** Ad events: ad_banner_impression, ad_interstitial_shown, ad_reward_earned, ad_app_open_shown, ... */
export function trackAdEvent(name: string) {
  return logAnalyticsEvent(name);
}

export function trackAdImpressionBanner() {
  return logAnalyticsEvent('ad_banner_impression');
}

export function trackAdShownInterstitial() {
  return logAnalyticsEvent('ad_interstitial_shown');
}
