import type { AdFormat } from './remoteConfig';

/** Production AdMob units for Lo Shu Lab / Ank (com.samay.ank), publisher ca-app-pub-1744216572388334. __DEV__ uses Google test units (see remoteConfig.ts). */
export const DEFAULT_UNITS: Record<AdFormat, string> = {
  banner: 'ca-app-pub-1744216572388334/6899943975',
  interstitial: 'ca-app-pub-1744216572388334/7460723310',
  rewarded: 'ca-app-pub-1744216572388334/2863430383',
  native: 'ca-app-pub-1744216572388334/2885987829',
  app_open: 'ca-app-pub-1744216572388334/6106726730',
};
