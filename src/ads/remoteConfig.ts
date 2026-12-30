import { Platform } from 'react-native';
import { DEFAULT_AD_CAPS, type AdCaps } from '../logic/adGate';
import { DEFAULT_UNITS } from './units';

/**
 * Ad unit IDs and frequency caps, overridable via Firebase Remote Config.
 * Code defaults (units.ts + DEFAULT_AD_CAPS) are the fallback whenever
 * Remote Config is unavailable, not yet fetched, or holds an invalid value.
 *
 * Remote Config keys (all strings), where <os> is the running platform:
 *   admob_<os>_banner_unit_id, admob_<os>_interstitial_unit_id, admob_<os>_rewarded_unit_id,
 *   admob_<os>_native_unit_id, admob_<os>_app_open_unit_id,
 *   admob_fullscreen_min_interval_ms, admob_fullscreen_max_per_session,
 *   admob_post_paywall_quiet_ms, admob_reward_unlock_hours
 */

export type AdFormat = 'banner' | 'interstitial' | 'rewarded' | 'native' | 'app_open';
const FORMATS: AdFormat[] = ['banner', 'interstitial', 'rewarded', 'native', 'app_open'];

export function unitKey(format: AdFormat): string {
  return `admob_${Platform.OS}_${format}_unit_id`;
}

const CAP_KEYS = {
  fullscreenMinIntervalMs: 'admob_fullscreen_min_interval_ms',
  fullscreenMaxPerSession: 'admob_fullscreen_max_per_session',
  postPaywallQuietMs: 'admob_post_paywall_quiet_ms',
  rewardUnlockHours: 'admob_reward_unlock_hours',
} as const;

function defaults(): Record<string, string | number> {
  const d: Record<string, string | number> = {};
  for (const f of FORMATS) d[unitKey(f)] = DEFAULT_UNITS[f];
  d[CAP_KEYS.fullscreenMinIntervalMs] = DEFAULT_AD_CAPS.fullscreenMinIntervalMs;
  d[CAP_KEYS.fullscreenMaxPerSession] = DEFAULT_AD_CAPS.fullscreenMaxPerSession;
  d[CAP_KEYS.postPaywallQuietMs] = DEFAULT_AD_CAPS.postPaywallQuietMs;
  d[CAP_KEYS.rewardUnlockHours] = DEFAULT_AD_CAPS.rewardUnlockMs / 3_600_000;
  return d;
}

/** Remote overrides; empty until Remote Config has been fetched. */
let overrides: Record<string, string> = {};
let started = false;
const listeners = new Set<() => void>();

const UNIT_RE = /^ca-app-pub-\d{16}\/\d{10}$/;

/** Google's test units, used only in development. Loaded on use so the ads library is never needed to open the app. */
function testUnit(format: AdFormat): string {
  const { TestIds } = require('react-native-google-mobile-ads') as typeof import('react-native-google-mobile-ads');
  return { banner: TestIds.ADAPTIVE_BANNER || TestIds.BANNER, interstitial: TestIds.INTERSTITIAL, rewarded: TestIds.REWARDED, native: TestIds.NATIVE, app_open: TestIds.APP_OPEN }[format];
}

/** Ad unit ID for a format on the current platform (remote override, else code default). */
export function adUnitId(format: AdFormat): string {
  if (typeof __DEV__ !== 'undefined' && __DEV__ && Platform.OS !== 'web') {
    const test = testUnit(format);
    if (test) return test;
  }
  const fallback = DEFAULT_UNITS[format];
  const remote = overrides[unitKey(format)]?.trim();
  return remote && UNIT_RE.test(remote) ? remote : fallback;
}

function num(key: string, fallback: number, min: number): number {
  const raw = overrides[key];
  if (raw == null || raw.trim() === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= min ? n : fallback;
}

/** Current caps (remote overrides, else code defaults). */
export function adCaps(): AdCaps {
  return {
    fullscreenMinIntervalMs: num(CAP_KEYS.fullscreenMinIntervalMs, DEFAULT_AD_CAPS.fullscreenMinIntervalMs, 0),
    fullscreenMaxPerSession: Math.floor(num(CAP_KEYS.fullscreenMaxPerSession, DEFAULT_AD_CAPS.fullscreenMaxPerSession, 0)),
    postPaywallQuietMs: num(CAP_KEYS.postPaywallQuietMs, DEFAULT_AD_CAPS.postPaywallQuietMs, 0),
    rewardUnlockMs: num(CAP_KEYS.rewardUnlockHours, DEFAULT_AD_CAPS.rewardUnlockMs / 3_600_000, 0) * 3_600_000,
  };
}

export function subscribeAdConfig(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Test helper / injection point. */
export function __setAdOverridesForTests(values: Record<string, string>): void {
  overrides = { ...values };
  listeners.forEach((l) => l());
}

/** Fetch Remote Config once at app start. Failures keep the code defaults. */
export function loadAdRemoteConfig(): void {
  if (started || Platform.OS === 'web') return;
  started = true;
  void (async () => {
    try {
      const rc = await import('@react-native-firebase/remote-config');
      const remoteConfig = rc.getRemoteConfig();
      remoteConfig.defaultConfig = defaults();
      remoteConfig.settings = { ...remoteConfig.settings, minimumFetchIntervalMillis: 60 * 60 * 1000 };
      await rc.fetchAndActivate(remoteConfig);
      const all = rc.getAll(remoteConfig);
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(all)) {
        if (k.startsWith('admob_')) next[k] = v.asString();
      }
      overrides = next;
      listeners.forEach((l) => l());
    } catch {
      /* keep code defaults */
    }
  })();
}
