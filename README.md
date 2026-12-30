# Ank Numerology (working name)
Expo SDK 58 / React Native. Run tests: `npm test`. Types: `npm run typecheck`.
Free check = full Future Report. Name Report $9.99 (`ank_name_report`). Ank Pro: weekly $2.99, monthly $5.99, yearly $29.99 (free trial only when App Store Connect offers one), lifetime $39.99 — native StoreKit via `expo-iap` with the ASC product IDs `ank_pro_weekly|monthly|yearly|lifetime`. Prices and trials in the app come only from the store. Nine onboarding screens, then one dismissible paywall.
Local StoreKit file: `storekit/AnkNumerology.storekit`.
Env: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_TERMS_URL`. Optional: `GoogleService-Info.plist` at repo root for Firebase Analytics.
Open: report-api App Store Server API verification, translations, privacy/terms URLs.
