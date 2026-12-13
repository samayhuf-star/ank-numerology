/**
 * Single source of truth for AdMob app IDs and ad unit IDs.
 *
 * Publisher: pub-1744216572388334
 *
 * !!! ALL IDS BELOW ARE GOOGLE TEST IDS (// TEST). No real iOS units exist for
 * Ank yet. Before release, create the units in AdMob and replace every value
 * (or override unit IDs via Firebase Remote Config keys admob_ios_*_unit_id).
 * Google sample IDs: https://developers.google.com/admob/ios/test-ads
 */

/** @type {const} */
const ADMOB = {
  publisherId: 'pub-1744216572388334',

  iosAppId: 'ca-app-pub-3940256099942544~1458002511', // TEST
  androidAppId: 'ca-app-pub-3940256099942544~3347511713', // TEST

  iosBannerUnitId: 'ca-app-pub-3940256099942544/2934735716', // TEST
  androidBannerUnitId: 'ca-app-pub-3940256099942544/9214589741', // TEST
  iosInterstitialUnitId: 'ca-app-pub-3940256099942544/4411468910', // TEST
  androidInterstitialUnitId: 'ca-app-pub-3940256099942544/1033173712', // TEST
  iosRewardedUnitId: 'ca-app-pub-3940256099942544/1712485313', // TEST
  androidRewardedUnitId: 'ca-app-pub-3940256099942544/5224354917', // TEST
  iosNativeUnitId: 'ca-app-pub-3940256099942544/3986624511', // TEST
  androidNativeUnitId: 'ca-app-pub-3940256099942544/2247696110', // TEST
  iosAppOpenUnitId: 'ca-app-pub-3940256099942544/5575463023', // TEST
  androidAppOpenUnitId: 'ca-app-pub-3940256099942544/9257395921', // TEST
};

module.exports = ADMOB;
