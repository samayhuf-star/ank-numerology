import React, { useEffect, useRef, useState } from 'react';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { useFonts, Fraunces_500Medium, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { AppState, I18nManager } from 'react-native';
import { StoreProvider, useStore } from '../store';
import { AuthProvider, useAuth } from '../services/auth';
import { logAppOpen } from '../services/analytics';
import { resetPaywallSession } from '../logic/paywallPrompt';
import { checkDailyPaywallOnOpen } from '../services/paywallEngagement';
import { PRODUCT_IDS, initPurchases, setPurchaseHandler, syncEntitlements } from '../services/purchases';
import { initAds } from '../ads/init';
import { loadAdRemoteConfig } from '../ads/remoteConfig';
import { loadAdSessionState, markAdSessionCompleted } from '../ads/session';
import { setAdContext } from '../ads/fullscreen';
import { maybeShowAppOpen, preloadAppOpen } from '../ads/appOpen';
import { preloadInterstitial } from '../ads/interstitial';
import { initPush } from '../services/push';
import { restoreReports } from '../services/restoreReports';
import { reschedule } from '../services/notifications';
import { flush } from '../services/reportApi';
import { confirmPaidOrder, mergePending } from '../logic/delivery';
import { applyRestored } from '../logic/restore';
import { FONT_WAIT_MS } from '../logic/startup';
import { daysIndex } from '../engine/cycles';
import { isRtl } from '../i18n/languages';
import { C } from '../theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Boot() {
  const { s, set, active } = useStore();
  const auth = useAuth();
  const router = useRouter();
  const latest = useRef(s);
  const latestAuth = useRef(auth);
  const wasInBackground = useRef(false);
  const storeAsked = useRef(false); // no consent prompt before we know whether they have Pro
  useEffect(() => { latest.current = s; latestAuth.current = auth; }, [s, auth]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      // 'inactive' is not leaving: permission prompts, the purchase sheet and Control Centre cause it too.
      if (state === 'background') {
        wasInBackground.current = true;
        resetPaywallSession();
        void markAdSessionCompleted();
        return;
      }
      const snapshot = latest.current;
      if (state !== 'active' || !wasInBackground.current) return;
      wasInBackground.current = false;
      if (!snapshot.loaded) return;
      if (storeAsked.current && !snapshot.ent.pro) initAds();
      if (!snapshot.onboarded) return;
      const profile = snapshot.profiles.find(p => p.id === snapshot.activeId) ?? snapshot.profiles[0] ?? null;
      void set({ lastOpenDay: daysIndex(new Date()) });
      reschedule(snapshot, profile).catch(() => {});
      void checkDailyPaywallOnOpen(snapshot, set, router).then((paywall) => { if (!paywall && !latest.current.ent.pro) void maybeShowAppOpen(); });
      const signed = latestAuth.current;
      const attempted = signed.billingReady ? snapshot.pendingOrders.filter(o => !o.ownerId || o.ownerId === signed.account?.id) : [];
      if (attempted.length) flush(attempted).then(left => set(cur => ({ pendingOrders: mergePending(cur.pendingOrders, attempted, left) }))).catch(() => {});
    });
    return () => sub.remove();
  }, [set, router]);
  const [fontsLoaded, fontError] = useFonts({ Fraunces_500Medium, Fraunces_700Bold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });

  // A font that fails or stalls must not keep the app closed: open with the system font instead.
  const [fontWaitOver, setFontWaitOver] = useState(false);
  useEffect(() => { const t = setTimeout(() => setFontWaitOver(true), FONT_WAIT_MS); return () => clearTimeout(t); }, []);
  const ready = s.loaded && (fontsLoaded || !!fontError || fontWaitOver);
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);

  // The store is checked in the background, after the first screen is allowed to show. `storeChecked` turns true even if it never answers.
  const [storeChecked, setStoreChecked] = useState(false);
  useEffect(() => {
    if (!s.loaded) return;
    setPurchaseHandler(async (productId, transactionId) => {
      if (productId === PRODUCT_IDS.nameReport) return set((cur) => confirmPaidOrder(cur, transactionId));
      return (await syncEntitlements(set)).pro !== null; // finish only once the store has answered and Pro is saved
    });
    initPurchases();
    void syncEntitlements(set).catch(() => {}).then(() => { storeAsked.current = true; setStoreChecked(true); });
    return () => setPurchaseHandler(null);
  }, [s.loaded, set]);

  // Ads: Remote Config overrides, UMP + ATT, then SDK init. Subscribers never load or show ads.
  useEffect(() => {
    if (!storeChecked || s.ent.pro) return;
    loadAdRemoteConfig();
    void loadAdSessionState().then(() => initAds());
  }, [storeChecked, s.ent.pro]);
  useEffect(() => {
    if (!s.loaded) return;
    setAdContext({ entitled: s.ent.pro, onboarding: !s.onboarded });
    preloadInterstitial(s.ent.pro);
    preloadAppOpen(s.ent.pro);
  }, [s.loaded, s.ent.pro, s.onboarded]);
  // OneSignal starts only with consent required; consent follows the user's tips choice.
  useEffect(() => { if (s.loaded) initPush(s.notif.tips === 'yes'); }, [s.loaded, s.notif.tips]);

  // Right-to-left languages (Urdu, Sindhi). Takes effect on next launch on native.
  useEffect(() => {
    const rtl = isRtl(s.language);
    if (s.loaded && I18nManager.isRTL !== rtl) { I18nManager.allowRTL(rtl); I18nManager.forceRTL(rtl); }
  }, [s.loaded, s.language]);

  useEffect(() => {
    if (!s.loaded) return;
    void logAppOpen();
    const today = daysIndex(new Date());
    void set((cur) => ({ lastOpenDay: today, startDay: cur.startDay || today }));
  }, [s.loaded, set]);

  // Only once screens exist: opening a screen earlier is an error.
  useEffect(() => {
    if (!ready || !latest.current.onboarded) return;
    void checkDailyPaywallOnOpen(latest.current, set, router).then((paywall) => {
      if (!paywall) setTimeout(() => { if (!latest.current.ent.pro) void maybeShowAppOpen(); }, 800);
    });
  }, [ready, set, router]);

  useEffect(() => {
    if (!s.loaded || !auth.billingReady) return;
    const cur = latest.current;
    // Reinstall / new phone: the store says they bought a report but this device has no paid profiles, so rebuild them from the server ledger.
    if (storeChecked && cur.ent.reportBuyer && cur.paidProfiles.length === 0) {
      void restoreReports().then((rep) => { if (rep) void set((now) => applyRestored(now, rep)); }).catch(() => {});
    }
    const attempted = cur.pendingOrders.filter(o => !o.ownerId || o.ownerId === auth.account?.id);
    if (attempted.length) flush(attempted).then(left => set(now => ({ pendingOrders: mergePending(now.pendingOrders, attempted, left) }))).catch(() => {});
  }, [s.loaded, storeChecked, auth.billingReady, auth.account?.id, set]);

  // Keep the rolling notification schedule fresh whenever relevant settings change.
  useEffect(() => {
    if (!s.loaded || !s.onboarded) return;
    reschedule(s, active).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.loaded, s.onboarded, s.notif, s.ent.reportBuyer, s.paidProfiles.length, active?.id, active?.name, active?.day, active?.month, active?.year]);

  // Tapping a tip opens the Name Report, also when the tap is what started the app.
  useEffect(() => {
    if (!ready || !s.onboarded) return;
    const open = (r: Notifications.NotificationResponse | null) => {
      if (r?.notification.request.content.data?.screen !== 'name-report') return;
      try { Notifications.clearLastNotificationResponse(); } catch { /* not on this platform */ }
      router.push('/name-report');
    };
    try { open(Notifications.getLastNotificationResponse()); } catch { /* not on this platform */ }
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [ready, s.onboarded, router]);

  if (!ready) return null;
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />
    </>
  );
}
export default function Root() { return <StoreProvider><AuthProvider><Boot /></AuthProvider></StoreProvider>; }
