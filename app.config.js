const fs = require('fs');
const path = require('path');

const appJson = require('./app.json');
const admob = require('./admob.config.js');

/** Google-recommended SKAdNetwork identifiers for AdMob (update periodically). */
const SK_AD_NETWORK_ITEMS = [
  'cstr6suwn9.skadnetwork',
  '4fzdc2evr5.skadnetwork',
  '2fnua5tdw4.skadnetwork',
  'ydx93a7ass.skadnetwork',
  'p78axxw29g.skadnetwork',
  'v72qych5uu.skadnetwork',
  'ludvb6z3bs.skadnetwork',
  'cp8zw746q7.skadnetwork',
  '3sh42y64q3.skadnetwork',
  'c6k4g5qg8m.skadnetwork',
  's39g8k73mm.skadnetwork',
  'wg4vff78zm.skadnetwork',
  '3qy4746246.skadnetwork',
  'f38h382jlk.skadnetwork',
  'hs6bdukanm.skadnetwork',
  'mlmmfzh3r3.skadnetwork',
  'v4nxqhlyqp.skadnetwork',
  'wzmmz9fp6w.skadnetwork',
  'su67r6k2v3.skadnetwork',
  'yclnxrl5pm.skadnetwork',
  't38b2kh725.skadnetwork',
  '7ug5zh24hu.skadnetwork',
  'gta9lk7p23.skadnetwork',
  'vutu7akeur.skadnetwork',
  'y5ghdn5j9k.skadnetwork',
  'v9wttpbfk9.skadnetwork',
  'n38lu8286q.skadnetwork',
  '47vhws6wlr.skadnetwork',
  'kbd757ywx3.skadnetwork',
  '9t245vhmpl.skadnetwork',
  'a2p9lx4jpn.skadnetwork',
  '22mmun2rn5.skadnetwork',
  '44jx6755aq.skadnetwork',
  'k674qkevps.skadnetwork',
  '4468km3ulz.skadnetwork',
  '2u9pt9hc89.skadnetwork',
  '8s468mfl3y.skadnetwork',
  'klf5c3l5u5.skadnetwork',
  'ppxm28t8ap.skadnetwork',
  'kbmxgpxpgc.skadnetwork',
  'uw77j35x4d.skadnetwork',
  '578prtvx9j.skadnetwork',
  '4dzt52r2t5.skadnetwork',
  'tl55sbb4fm.skadnetwork',
  'c3frkrj4fj.skadnetwork',
  'e5fvkxwrpn.skadnetwork',
  '8c4e2ghe7u.skadnetwork',
  '3rd42ekr43.skadnetwork',
  '97r2b46745.skadnetwork',
  '3qcr597p9d.skadnetwork',
];

const ATT_USAGE =
  'Ank uses this identifier to show you more relevant ads. You can decline and still use the app; ads may be less personalized.';


// Cloud builds from GitHub get the (gitignored) file from the EAS file variable GOOGLE_SERVICE_INFO_PLIST.
const googleServicesPlist = process.env.GOOGLE_SERVICE_INFO_PLIST || path.join(__dirname, 'GoogleService-Info.plist');
const hasFirebase = fs.existsSync(googleServicesPlist);

function stripFirebasePlugins(plugins) {
  return plugins.filter((entry) => {
    const name = Array.isArray(entry) ? entry[0] : entry;
    return name !== '@react-native-firebase/app' && name !== '@react-native-firebase/analytics';
  });
}

/** @type {import('expo/config').ExpoConfig} */
module.exports = () => {
  // True on EAS iPhone builds and in Xcode's own config step.
  const iosBuild = process.env.EAS_BUILD_PLATFORM === 'ios' || /^iphone/.test(process.env.PLATFORM_NAME ?? '');
  const plugins = stripFirebasePlugins([...appJson.expo.plugins]);
  // Android: Firebase Analytics via the committed google-services.json (krosz-apps-149e0, com.samay.ank).
  const androidGoogleServices = path.join(__dirname, 'google-services.json');
  const hasAndroidFirebase = !iosBuild && fs.existsSync(androidGoogleServices);
  if (hasFirebase || hasAndroidFirebase) {
    plugins.push('@react-native-firebase/app', '@react-native-firebase/analytics');
  }
  // AdMob: app IDs come from admob.config.js.
  plugins.push([
    'react-native-google-mobile-ads',
    {
      ...(iosBuild ? {} : { androidAppId: admob.androidAppId }),
      iosAppId: admob.iosAppId,
      delayAppMeasurementInit: true,
      userTrackingUsageDescription: ATT_USAGE,
      skAdNetworkItems: SK_AD_NETWORK_ITEMS,
    },
  ]);
  plugins.push(['expo-tracking-transparency', { userTrackingPermission: ATT_USAGE }]);

  const ios = { ...appJson.expo.ios };
  if (hasFirebase) ios.googleServicesFile = googleServicesPlist;
  else delete ios.googleServicesFile;

  if (iosBuild) plugins.push('./plugins/withoutOtherPlatform');
  const { android, ...shared } = appJson.expo;

  return {
    ...shared,
    ...(iosBuild ? { platforms: ['ios'] } : { android: { ...android, versionCode: 5, ...(hasAndroidFirebase ? { googleServicesFile: './google-services.json' } : {}) } }),
    plugins,
    ios,
    extra: {
      ...appJson.expo.extra,
      firebaseEnabled: hasFirebase,
    },
  };
};