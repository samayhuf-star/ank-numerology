import { Platform } from 'react-native';

/**
 * Android is 100% free with ads: every feature and report is unlocked and no purchase UI is shown. iOS is unchanged.
 * The flag is published on globalThis so pure logic modules (run by the node test runner) can read it
 * without importing react-native. It is set when the root layout loads, before any screen renders.
 */
export const ANDROID_FREE_WITH_ADS = Platform.OS === 'android';
(globalThis as { __ANDROID_FREE_WITH_ADS__?: boolean }).__ANDROID_FREE_WITH_ADS__ = ANDROID_FREE_WITH_ADS;
