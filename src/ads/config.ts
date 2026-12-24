import { adUnitId } from './remoteConfig';

/** Unit IDs: Firebase Remote Config override, falling back to units.ts. */
export const bannerUnitId = (): string => adUnitId('banner');
export const interstitialUnitId = (): string => adUnitId('interstitial');
export const rewardedUnitId = (): string => adUnitId('rewarded');
export const nativeUnitId = (): string => adUnitId('native');
export const appOpenUnitId = (): string => adUnitId('app_open');
