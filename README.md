# Ank Numerology (working name)
Expo SDK 58 / React Native. Run tests: `npm test`. Types: `npm run typecheck`.
Free check = full Future Report. Name Report $9.99 (consumable `ank_name_report`, grants lifetime entitlement `report_buyer` = 5 checks/day). Pro = unlimited ($19.99/yr, 3-day trial; $3.99/mo).
iOS subscriptions use native StoreKit 2 via `expo-iap` (product IDs `ank_pro_weekly`, `ank_pro_monthly`, `ank_pro_yearly`, `ank_pro_lifetime`, and `ank_name_report`). Local testing: `storekit/AnkNumerology.storekit`.
Env: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_TERMS_URL`. Optional: add `GoogleService-Info.plist` at the repo root to enable Firebase Analytics on iOS builds.
Open: report backend (PDF + email), translations, privacy/terms URLs, RevenueCat dashboard setup, app name.
