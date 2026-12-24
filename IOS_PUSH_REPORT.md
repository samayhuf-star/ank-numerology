# iOS push report – Ank Numerology (com.samay.ank, ASC 6835341528)
Branch `ios-push/spec-1213` (base: PR #11). Nothing pushed; no EAS build/submit run.

## Already in place from PR #11 (verified)
- RevenueCat fully removed (no `react-native-purchases`, keys or plugin; only stale comments mention it by name). Native StoreKit 2 via `expo-iap`.
- Plans: weekly $2.99, monthly $5.99, yearly $29.99 (7-day StoreKit intro), lifetime $39.99 (non-consumable, app-side 7-day trial). Restore Purchases on paywall.
- Paywall after onboarding and at daily-open / every-N-actions / gated features / settings.
- 9-screen onboarding (within the 8–10 spec). OneSignal + 4 local reminder types (daily, weekly, personal-year, practice; ~1–3/day max) with per-type and master opt-outs in Settings.
- Firebase Analytics (`onboarding_complete`, `paywall_view`, purchase events).

## Changed in this job
- **Ads (new)**: `react-native-google-mobile-ads`; `src/ads/*` (banner on Today, native card on Chart, interstitial at tab-focus key actions, app-open on cold start/foreground, rewarded on Forecast). Logic in `src/logic/adGate.ts` (pure).
- **Consent**: UMP `AdsConsent.gatherConsent()` then ATT (`expo-tracking-transparency`, `NSUserTrackingUsageDescription`) before `mobileAds().initialize()`. SKAdNetworkItems via plugin config in `app.config.js`.
- **Caps**: 1 full-screen ad / 3 min, 3 / session, none in onboarding or while paywall visible or <60s after it closes, no app-open or interstitial in first session. Rewarded is opt-in and unlocks "all 12 forecast months" for 24h. Subscribers (`ent.pro`) get zero ads.
- **Remote Config** (`@react-native-firebase/remote-config`): keys `admob_{ios|android}_{banner|interstitial|rewarded|native|app_open}_unit_id`, `admob_fullscreen_min_interval_ms`, `admob_fullscreen_max_per_session`, `admob_post_paywall_quiet_ms`, `admob_reward_unlock_hours`; code defaults otherwise.
- Ad analytics events: `ad_banner_impression`, `ad_interstitial_shown`, `ad_reward_earned`, etc.
- Paywall close is now a visible ✕ from first frame; paywall visibility feeds the ad gate.
- `app.json`: version 1.0.3, buildNumber 18, `googleServicesFile`, `expo-build-properties` `useFrameworks: "static"`, `extra.oneSignalAppId`, NSE appExtension for EAS. `app.config.js` adds AdMob/ATT plugins and drops the plist ref if the file is missing (removed hardcoded buildNumber 3). `eas.json`: `appVersionSource: local`, no `autoIncrement`.
- `GoogleService-Info.plist` stays gitignored / uncommitted. `extra.eas.projectId` and `owner` untouched.

## Product IDs (existing, kept)
`ank_pro_weekly|monthly|yearly|lifetime` (+ `ank_name_report` consumable report). Corrected to the IDs that exist in App Store Connect (the earlier com.krosz.anknumerology.* IDs do not exist in ASC, so prices never loaded).

## OneSignal
App id `6d429b65-b452-457f-82c8-f42e439570c7` (existing, from `eas.json` env); now also in `app.json extra.oneSignalAppId` as fallback. App Group for the NSE: `group.com.samay.ank.onesignal` (plugin default; NSE bundle id `com.samay.ank.OneSignalNotificationServiceExtension`).

## AdMob test IDs
All IDs in `admob.config.js` are Google TEST IDs (iOS app id `ca-app-pub-3940256099942544~1458002511`), each marked `// TEST`. **Replace with real pub-1744216572388334 units before release** (or override via Remote Config). Real Android ids from other apps were not used.

## Verification
- `npm install`: OK. `npx tsc --noEmit`: 0 errors.
- Tests: 91 pass / 0 fail, run with `npx tsx --test tests/*.test.ts` (sandbox Node is v20; the repo's `npm test` script needs Node ≥22 for `--experimental-strip-types`). 9 new ad-cap tests in `tests/adGate.test.ts` (added to `npm test`).
- `expo config --type public`: OK (1.0.3 / 18 / static frameworks / googleServicesFile).
- `expo lint`: 0 errors, 9 pre-existing warnings.
- `expo-doctor`: 2 checks failed – Node 20 below Expo's required ≥22.13 (sandbox) and 9 SDK patch-version mismatches (expo-router, react-native-screens, react-native 0.88.2, etc.). Not fixed; run `npx expo install --check`.

## Remaining gaps
- No device/simulator run (native modules untested at runtime; needs dev build).
- Real AdMob units, App Store Connect product/IAP confirmation, and `eas credentials` for the NSE/App Group are still needed.
- Native ad uses a simple in-app styled card; banner only on Today tab.
- Privacy policy/nutrition labels should be updated for ads/ATT.

## Build 22 (1.0.3)
- Merged to `main`. Android ad IDs, package settings, permissions and channel code no longer ship in the iPhone app (`src/ads/units*.ts`, `src/services/notificationChannel*.ts`, `plugins/withoutOtherPlatform.js`).
- Rating prompt after the first reading (from `aso/metadata-2026-11-27`); report prices come from the store instead of a fixed $9.99.
