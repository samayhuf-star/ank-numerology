import { goalLines } from '../logic/goal';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, Text, View } from 'react-native';
import { ANDROID_FREE_WITH_ADS } from '../androidFree';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Eyebrow, H1, P, Screen } from '../components/ui';
import { useStore } from '../store';
import { useAuth } from '../services/auth';
import { restoreReports } from '../services/restoreReports';
import { buyPlan, proPlans, purchasesReady, refreshEntitlements, restore, type ProPlan } from '../services/purchases';
import { CONFIG } from '../config';
import { C, F } from '../theme';
import { logPaywallView, logTrialStart, type PaywallPlacement } from '../services/analytics';
import { setAdContext } from '../ads/fullscreen';
import { markAutomaticPaywallShown } from '../logic/paywallPrompt';
import { getLifetimeTrialStatus, startLifetimeTrial } from '../services/lifetimeTrial';
import {
  BENEFITS, defaultPlan, fallbackOffers, headlineFor, lifetimePlanWithAppTrial, offersFromStore, planCta, type PlanKey, type PlanOffer, type StorePlan,
} from '../logic/paywall';

function Badge({ children }: { children: string }) {
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: 'rgba(232,185,96,0.16)', borderColor: C.goldLine, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text style={{ fontFamily: F.sansSemi, color: C.goldSoft, fontSize: 12, lineHeight: 16 }}>{children}</Text>
    </View>
  );
}

function storePlans(plans: ProPlan[]): StorePlan[] {
  return plans.map((p) => {
    const sub = p.product as {
      introductoryPricePaymentModeIOS?: string;
      introductoryPriceNumberOfPeriodsIOS?: string | null;
      introductoryPriceSubscriptionPeriodIOS?: string | null;
      price?: number | null;
    };
    const periodCount = parseInt(sub.introductoryPriceNumberOfPeriodsIOS ?? '0', 10) || 0;
    const periodUnit = String(sub.introductoryPriceSubscriptionPeriodIOS ?? 'DAY');
    const freeIntro = sub.introductoryPricePaymentModeIOS === 'free-trial';
    const intro = freeIntro && periodCount > 0
      ? { price: 0, periodUnit, periodNumberOfUnits: periodCount }
      : null;
    return {
      key: p.key,
      label: p.label,
      price: p.product.displayPrice,
      amount: p.product.price ?? 0,
      intro,
    };
  });
}

function parsePlacement(raw: string | string[] | undefined): PaywallPlacement {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === 'post_onboarding' || value === 'daily' || value === 'usage' || value === 'settings') return value;
  return 'usage';
}

function parsePlanSelect(raw: string | string[] | undefined): PlanKey | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === 'weekly' || value === 'monthly' || value === 'annual' || value === 'lifetime') return value;
  return undefined;
}

const LIFETIME_APP_TRIAL_ANALYTICS_ID = 'ank_pro_lifetime_app_trial';

// Native StoreKit paywall (expo-iap). Live prices only — no RevenueCat offerings.
/**
 * Android is 100% free with ads: the paywall route never shows purchase UI. It continues to the app
 * (onboarding) or goes back. iOS renders the unchanged paywall below.
 */
export default function PaywallRoute() {
  if (ANDROID_FREE_WITH_ADS) return <AndroidPaywallBypass />;
  return <Paywall />;
}

function AndroidPaywallBypass() {
  const router = useRouter();
  const params = useLocalSearchParams<{ placement?: string }>();
  useEffect(() => {
    if (params.placement !== 'post_onboarding' && router.canGoBack()) router.back();
    else router.replace('/(tabs)/today');
  }, [router, params.placement]);
  return null;
}

function Paywall() {
  const router = useRouter();
  const { s, set } = useStore();
  const auth = useAuth();
  const params = useLocalSearchParams<{ reason?: string | string[]; placement?: string | string[]; nextStep?: string | string[]; select?: string | string[] }>();
  const reason = Array.isArray(params.reason) ? params.reason[0] : params.reason;
  const placement = parsePlacement(params.placement);
  const initialSelect = parsePlanSelect(params.select);
  const nextStep = Array.isArray(params.nextStep) ? params.nextStep[0] : params.nextStep;
  const copy = headlineFor(reason);
  const [step, setStep] = useState<'benefits' | 'pricing'>('benefits');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  useEffect(() => {
    setAdContext({ paywallVisible: true });
    return () => setAdContext({ paywallVisible: false });
  }, []);
  const [catalog, setCatalog] = useState<ProPlan[]>([]);
  const [offers, setOffers] = useState<PlanOffer[]>([]);
  const [pick, setPick] = useState<PlanKey>(initialSelect ?? 'annual');
  const [lifetimeTrialEligible, setLifetimeTrialEligible] = useState(false);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const viewed = useRef(false);

  const loadCatalog = useCallback(async () => {
    setReady(false);
    setLoadError(null);
    try {
      const trialStatus = await getLifetimeTrialStatus();
      setLifetimeTrialEligible(trialStatus.eligible);
      if (!purchasesReady()) {
        setLoadError('In-app purchases are not available on this device.');
        setCatalog([]);
        setOffers(lifetimePlanWithAppTrial(fallbackOffers(), { eligible: trialStatus.eligible }));
        return;
      }
      const plans = await proPlans();
      const base = plans.length ? offersFromStore(storePlans(plans)) : fallbackOffers();
      const next = lifetimePlanWithAppTrial(base, { eligible: trialStatus.eligible });
      setCatalog(plans);
      setOffers(next);
      setPick(initialSelect && next.some((o) => o.key === initialSelect) ? initialSelect : defaultPlan(next));
      if (!plans.length) {
        setLoadError('We could not load subscription plans from the App Store. Prices below are typical; tap Retry or continue when the store responds.');
      }
    } catch (e: unknown) {
      setLoadError(e instanceof Error ? e.message : 'Could not load plans from the App Store.');
      setCatalog([]);
      setOffers(lifetimePlanWithAppTrial(fallbackOffers(), { eligible: false }));
      setPick(initialSelect ?? 'annual');
    } finally {
      setReady(true);
    }
  }, [initialSelect]);

  useEffect(() => { void Promise.resolve().then(loadCatalog); }, [loadCatalog]);

  useEffect(() => {
    if (viewed.current) return;
    viewed.current = true;
    if (placement === 'post_onboarding' || placement === 'daily' || placement === 'usage') markAutomaticPaywallShown();
    void logPaywallView(placement);
  }, [placement]);

  const chosen = offers.find((p) => p.key === pick) ?? offers[0];
  const chosenPlan = catalog.find((p) => p.key === chosen?.key);

  async function apply() {
    const e = await refreshEntitlements();
    if (e) set((c) => ({ ent: { pro: e.pro, reportBuyer: e.reportBuyer || c.ent.reportBuyer } }));
    return e;
  }

  function dismiss() {
    if (placement === 'post_onboarding' || nextStep === 'done') {
      // Home. replace so the paywall (and onboarding) are gone from the back stack.
      router.replace('/(tabs)/today');
      return;
    }
    router.back();
  }

  async function buy() {
    if (chosen?.key === 'lifetime' && chosen.hasTrial && lifetimeTrialEligible) {
      inFlight.current = true;
      setBusy(true);
      setMsg('');
      try {
        const status = await startLifetimeTrial();
        if (status.active) {
          await logTrialStart(LIFETIME_APP_TRIAL_ANALYTICS_ID);
          set((c) => ({ ent: { ...c.ent, pro: true } }));
          dismiss();
        } else setMsg('This device has already used the Lifetime free trial.');
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
      return;
    }
    if (!chosenPlan || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMsg('');
    try {
      const r = await buyPlan(chosenPlan, { hasTrial: chosen?.hasTrial });
      if (r.ok) {
        const e = await apply();
        if (e?.pro) dismiss();
      } else if (!r.cancelled) setMsg(r.message ?? 'Purchase failed');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function doRestore() {
    if (!auth.account) {
      router.push('/account');
      return;
    }
    if (!auth.billingReady) {
      setMsg('Connect your verified purchase account first. Open Manage account and retry.');
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMsg('');
    try {
      const e = await restore();
      if (e) set((c) => ({ ent: { pro: e.pro, reportBuyer: e.reportBuyer || c.ent.reportBuyer } }));
      const rep = await restoreReports(s);
      if (rep) {
        const { restoredCount, ...patch } = rep;
        set(patch);
      }
      const found = !!(e?.pro || e?.reportBuyer || rep?.restoredCount || rep?.unusedReports);
      const parts = [
        e?.pro ? 'Ank Pro restored.' : '',
        rep?.restoredCount ? `${rep.restoredCount} Complete Report${rep.restoredCount > 1 ? 's' : ''} unlocked again.` : '',
        rep?.unusedReports ? 'You have a Complete Report you have not used yet. Open Name Report to get it.' : '',
        !rep && e?.reportBuyer ? 'Could not reach our server to unlock your reports. Check your connection and restore again.' : '',
      ].filter(Boolean);
      setMsg(parts.length ? parts.join(' ') : found ? 'Purchases restored.' : 'No purchases found to restore.');
    } catch {
      setMsg('Could not restore. Please try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const lifetimeAppTrialCta = chosen?.key === 'lifetime' && chosen.hasTrial && lifetimeTrialEligible;
  const canPurchase = lifetimeAppTrialCta || (!!chosenPlan && !loadError);
  const cta = loadError && !chosenPlan && !lifetimeAppTrialCta ? 'Retry loading plans' : planCta(chosen, ready && canPurchase);
  const close = (
    <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={dismiss} hitSlop={8}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)' }}>
      <Text style={{ fontFamily: F.sansMed, color: C.text, fontSize: 22, lineHeight: 26 }}>✕</Text>
    </Pressable>
  );

  const shownOffers = offers.length ? offers : fallbackOffers();
  const yearly = shownOffers.find((o) => o.key === 'annual');
  const trialLine = yearly?.hasTrial && yearly.trialLabel ? `${yearly.trialLabel}, then ${yearly.price} ${yearly.period}` : null;

  if (step === 'benefits') return (
    <Screen footer={
      <View style={{ gap: 10 }}>
        <Text accessibilityLabel="Trial offer" style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 15, lineHeight: 21, textAlign: 'center', opacity: ready ? 1 : 0.6 }}>{trialLine ?? `${yearly?.price ?? ''} ${yearly?.period ?? ''}`.trim()}</Text>
        <Button title={trialLine ? 'Continue' : 'See plans'} onPress={() => { setStep('pricing'); if (loadError) void loadCatalog(); }} />
        <Button kind="ghost" title="Not now" onPress={dismiss} />
      </View>
    }>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <Eyebrow>Ank Pro</Eyebrow>
        {close}
      </View>
      <H1>{copy.title}</H1>
      <P muted={false}>{copy.body}</P>
      {s.ent.pro ? <Card gold><P muted={false}>Ank Pro is active on this Apple ID.</P></Card> : null}
      {goalLines(s.onb?.goal) ? <P>{goalLines(s.onb?.goal)!.pro}</P> : null}
      {BENEFITS.map((b, i) => (
        <Card key={b.title}>
          <Text style={{ fontFamily: F.sansSemi, color: C.gold, fontSize: 12, lineHeight: 16 }}>{`0${i + 1}`}</Text>
          <Text style={{ fontFamily: F.serif, color: C.text, fontSize: 22, lineHeight: 28 }}>{b.title}</Text>
          <P>{b.body}</P>
        </Card>
      ))}
      <Card gold>
        <Eyebrow>Plans and prices</Eyebrow>
        <View style={{ gap: 6, opacity: ready ? 1 : 0.55 }}>
          {shownOffers.map((o) => (
            <View key={o.key} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 15, lineHeight: 21 }}>{o.label}</Text>
              <Text style={{ fontFamily: F.sansSemi, color: C.gold, fontSize: 15, lineHeight: 21 }}>{`${o.price} ${o.period}`}</Text>
            </View>
          ))}
        </View>
        <P size={12}>{ready ? 'Prices are shown in your local currency by the App Store. Cancel anytime in your App Store subscription settings.' : 'Updating prices from the App Store…'}</P>
      </Card>
    </Screen>
  );

  return (
    <Screen footer={
      <View style={{ gap: 10 }}>
        {busy ? <ActivityIndicator color={C.gold} /> : null}
        <Button
          title={cta}
          disabled={busy || (canPurchase ? !ready : !loadError)}
          onPress={loadError && !canPurchase ? () => void loadCatalog() : buy}
        />
        <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 13, lineHeight: 18, textAlign: 'center' }}>Cancel anytime in your App Store subscription settings.</Text>
        <Button kind="ghost" title="Restore Purchases" disabled={busy} onPress={doRestore} />
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16, flexWrap: 'wrap' }}>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(CONFIG.privacyUrl)}><Text style={{ fontFamily: F.sansMed, color: C.goldSoft, fontSize: 13, lineHeight: 18 }}>Privacy Policy</Text></Pressable>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(CONFIG.termsUrl)}><Text style={{ fontFamily: F.sansMed, color: C.goldSoft, fontSize: 13, lineHeight: 18 }}>Terms of Service</Text></Pressable>
        </View>
      </View>
    }>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => setStep('benefits')}><Text style={{ fontFamily: F.sansMed, color: C.goldSoft, fontSize: 15, lineHeight: 20 }}>Back</Text></Pressable>
        {close}
      </View>
      <Eyebrow>Ank Pro</Eyebrow>
      <H1>Choose a plan</H1>
      <P>Prices and the yearly free trial come from the App Store. Lifetime includes a 7-day app-side trial (not a StoreKit intro offer), then a one-time purchase.</P>
      {msg ? <Text accessibilityRole="alert" style={{ color: C.muted, fontFamily: F.sans, lineHeight: 20 }}>{msg}</Text> : null}
      {loadError ? (
        <Card gold>
          <P muted={false}>{loadError}</P>
          <P size={13}>If this keeps happening, confirm the products are approved in App Store Connect and try again.</P>
        </Card>
      ) : null}
      {!ready ? <ActivityIndicator color={C.gold} /> : null}
      {ready && offers.map((p) => {
        const on = p.key === pick;
        return (
          <Pressable key={p.key} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setPick(p.key)}
            style={{ borderWidth: on ? 1.5 : 1, borderColor: on ? C.gold : C.goldLine, borderRadius: 22, padding: 16, backgroundColor: on ? C.cardElevated : C.card, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 17, lineHeight: 22 }}>{p.label}</Text>
                <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 13, lineHeight: 18 }}>{p.period}</Text>
              </View>
              <Text style={{ fontFamily: F.serif, color: C.gold, fontSize: 22, lineHeight: 28, flexShrink: 1, textAlign: 'right' }}>{p.price}</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {p.bestValue ? <Badge>Best value</Badge> : null}
              {p.savings ? <Badge>{p.savings}</Badge> : null}
              {p.trialLabel ? <Badge>{p.trialLabel}</Badge> : null}
            </View>
          </Pressable>
        );
      })}
      <Button kind="ghost" title={auth.account ? 'Manage account' : 'Sign in to restore reports'} disabled={busy} onPress={() => router.push('/account')} />
    </Screen>
  );
}