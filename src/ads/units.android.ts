import type { AdFormat } from './remoteConfig';

/** Google TEST units. Replace before any Android release. */
export const DEFAULT_UNITS: Record<AdFormat, string> = {
  banner: 'ca-app-pub-3940256099942544/9214589741',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
  native: 'ca-app-pub-3940256099942544/2247696110',
  app_open: 'ca-app-pub-3940256099942544/9257395921',
};
