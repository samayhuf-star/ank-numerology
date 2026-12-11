const fs = require('fs');
const path = require('path');

const appJson = require('./app.json');

const googleServicesPlist = path.join(__dirname, 'GoogleService-Info.plist');
const hasFirebase = fs.existsSync(googleServicesPlist);

function stripFirebasePlugins(plugins) {
  return plugins.filter((entry) => {
    const name = Array.isArray(entry) ? entry[0] : entry;
    return name !== '@react-native-firebase/app' && name !== '@react-native-firebase/analytics';
  });
}

/** @type {import('expo/config').ExpoConfig} */
module.exports = () => {
  const plugins = stripFirebasePlugins([...appJson.expo.plugins]);
  if (hasFirebase) {
    plugins.push('@react-native-firebase/app', '@react-native-firebase/analytics');
  }

  return {
    ...appJson.expo,
    plugins,
    ios: {
      ...appJson.expo.ios,
      buildNumber: '3',
      ...(hasFirebase ? { googleServicesFile: './GoogleService-Info.plist' } : {}),
    },
    extra: {
      ...appJson.expo.extra,
      firebaseEnabled: hasFirebase,
    },
  };
};