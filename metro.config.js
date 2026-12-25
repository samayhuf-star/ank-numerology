const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Web builds (used for the onboarding e2e run) cannot load these native-only modules.
// Native platforms are untouched: the redirect applies only when platform === 'web'.
const WEB_STUBBED = [
  'react-native-google-mobile-ads',
  '@react-native-firebase/app',
  '@react-native-firebase/analytics',
  '@react-native-firebase/remote-config',
  'react-native-onesignal',
  'expo-iap',
  'expo-tracking-transparency',
];
const stub = path.resolve(__dirname, 'scripts/web-stubs/native-module.js');
const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && WEB_STUBBED.includes(moduleName)) return { type: 'sourceFile', filePath: stub };
  return upstream ? upstream(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
