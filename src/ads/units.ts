import type { AdFormat } from './remoteConfig';

/** Real Ank ad units for iPhone. Other platforms have their own file, so their IDs never ship in the iPhone app. */
export const DEFAULT_UNITS: Record<AdFormat, string> = {
  banner: 'ca-app-pub-1744216572388334/6066132624',
  interstitial: 'ca-app-pub-1744216572388334/4837791375',
  rewarded: 'ca-app-pub-1744216572388334/4341987415',
  native: 'ca-app-pub-1744216572388334/3439969280',
  app_open: 'ca-app-pub-1744216572388334/3028905744',
};
