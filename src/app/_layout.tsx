import '../androidFree';
import React, { useEffect, useRef } from 'react';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { useFonts, Fraunces_500Medium, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { AppState, I18nManager, View } from 'react-native';
import { StoreProvider, useStore } from '../store';
import { AuthProvider, useAuth } from '../services/auth';
import { logAppOpen } from '../services/analytics';
import { resetPaywallSession } from '../logic/paywallPrompt';
import { checkDailyPaywallOnOpen } from '../services/paywallEngagement';
import { initPurchases, refreshEntitlements } from '../services/purchases';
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
import { mergePending } from '../logic/delivery';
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
  useEffect(() => { latest.current = s; latestAuth.current = auth; }, [s, auth]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background' || state === 'inactive') {
        resetPaywallSession();
        void markAdSessionCompleted();
        return;
      }
      const snapshot = latest.current;
      if (state !== 'active' || !snapshot.loaded || !snapshot.onboarded) return;
      const profile = snapshot.profiles.find(p => p.id === snapshot.activeId) ?? snapshot.profiles[0] ?? null;
      void set({ lastOpenDay: daysIndex(new Date()) });
      reschedule(snapshot, profile).catch(() => {});
      void checkDailyPaywallOnOpen(snapshot, set, router);
      if (!snapshot.ent.pro) void maybeShowAppOpen();
      const signed = latestAuth.current;
      const attempted = signed.billingReady ? snapshot.pendingOrders.filter(o => !o.ownerId || o.ownerId === signed.account?.id) : [];
      if (attempted.length) flush(attempted).then(left => set(cur => ({ pendingOrders: mergePending(cur.pendingOrders, attempted, left) }))).catch(() => {});
    });
    return () => sub.remove();
  }, [set, router]);
  const [fontsLoaded] = useFonts({ Fraunces_500Medium, Fraunces_700Bold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });

  useEffect(() => { if (fontsLoaded && s.loaded) SplashScreen.hideAsync().catch(() => {}); }, [fontsLoaded, s.loaded]);

  // Ads: Remote Config overrides, UMP + ATT, then SDK init. Subscribers never load or show ads.
  useEffect(() => {
    if (!s.loaded) return;
    loadAdRemoteConfig();
    void loadAdSessionState().then(() => initAds());
  }, [s.loaded]);
  useEffect(() => {
    if (!s.loaded) return;
    setAdContext({ entitled: s.ent.pro, onboarding: !s.onboarded });
    preloadInterstitial(s.ent.pro);
    preloadAppOpen(s.ent.pro);
  }, [s.loaded, s.ent.pro, s.onboarded]);
  const coldAppOpenTried = useRef(false);
  useEffect(() => {
    if (!s.loaded || !s.onboarded || s.ent.pro || coldAppOpenTried.current) return;
    coldAppOpenTried.current = true;
    const timer = setTimeout(() => { void maybeShowAppOpen(); }, 800);
    return () => clearTimeout(timer);
  }, [s.loaded, s.onboarded, s.ent.pro]);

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
    set((cur) => ({ lastOpenDay: today, startDay: cur.startDay || today }));
    if (initPurchases() && (auth.billingReady || !s.accountId)) refreshEntitlements().then(async (e) => {
      if (!e) return;
      set((cur) => ({ ent: { pro: e.pro, reportBuyer: e.reportBuyer || cur.ent.reportBuyer } }));
      // Reinstall / new phone: the store says they bought a report but this device has no paid profiles, so rebuild them from the server ledger.
      if (auth.billingReady && e.reportBuyer && s.paidProfiles.length === 0) {
        const rep = await restoreReports({ profiles: s.profiles, paidProfiles: s.paidProfiles, ent: { pro: e.pro, reportBuyer: true } });
        if (rep) { const { restoredCount, ...patch } = rep; set(patch); }
      }
    }).catch(() => {});
    if (s.onboarded && !s.ent.pro) void checkDailyPaywallOnOpen(s, set, router);
    if (auth.billingReady && s.pendingOrders.length) {
      const attempted = s.pendingOrders.filter(o => !o.ownerId || o.ownerId === auth.account?.id);
      flush(attempted).then(left => set(cur => ({ pendingOrders: mergePending(cur.pendingOrders, attempted, left) }))).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.loaded, auth.billingReady]);

  // Keep the rolling notification schedule fresh whenever relevant settings change.
  useEffect(() => {
    if (!s.loaded || !s.onboarded) return;
    reschedule(s, active).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.loaded, s.onboarded, s.notif, s.ent.reportBuyer, s.paidProfiles.length, active?.id, active?.name, active?.day, active?.month, active?.year]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const screen = (r.notification.request.content.data as any)?.screen;
      if (screen === 'name-report') router.push('/name-report');
    });
    return () => sub.remove();
  }, [router]);

  if (!fontsLoaded || !s.loaded) return null;
  return (
    <>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />
      </View>
    </>
  );
}
export default function Root() { return <StoreProvider><AuthProvider><Boot /></AuthProvider></StoreProvider>; }
