import { goalLines } from '../logic/goal';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Eyebrow, H1, P, Screen } from '../components/ui';
import { useStore } from '../store';
import { useAuth } from '../services/auth';
import { restoreReports } from '../services/restoreReports';
import { buyPlan, introTrialEligible, proPlans, purchasesReady, restore, syncEntitlements, type ProPlan } from '../services/purchases';
import { CONFIG } from '../config';
import { C, F } from '../theme';
import { logPaywallView, type PaywallPlacement } from '../services/analytics';
import { setAdContext } from '../ads/fullscreen';
import { markAutomaticPaywallShown } from '../logic/paywallPrompt';
import { applyRestored } from '../logic/restore';
import { mergeEntitlements } from '../logic/entitlements';
import {
  BENEFITS, defaultPlan, headlineFor, offersFromStore, planCta, type PlanKey, type PlanOffer, type StorePlan,
} from '../logic/paywall';

function Badge({ children }: { children: string }) {
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: 'rgba(232,185,96,0.16)', borderColor: C.goldLine, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text style={{ fontFamily: F.sansSemi, color: C.goldSoft, fontSize: 12, lineHeight: 16 }}>{children}</Text>
    </View>
  );
}

function storePlans(plans: ProPlan[], trialEligible: boolean): StorePlan[] {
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
    const intro = trialEligible && freeIntro && periodCount > 0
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

// Native StoreKit paywall (expo-iap). Live prices only — no RevenueCat offerings.
export default function Paywall() {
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
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const viewed = useRef(false);

  const loadCatalog = useCallback(async () => {
    setReady(false);
    setLoadError(null);
    try {
      if (!(await purchasesReady())) {
        setLoadError('The App Store is not available right now. Check your connection and try again.');
        setCatalog([]);
        setOffers([]);
        return;
      }
      const plans = await proPlans();
      const next = offersFromStore(storePlans(plans, plans.length > 0 && await introTrialEligible()));
      setCatalog(plans);
      setOffers(next);
      setPick(initialSelect && next.some((o) => o.key === initialSelect) ? initialSelect : defaultPlan(next));
      if (!plans.length) setLoadError('We could not load the plans from the App Store. Check your connection and try again.');
    } catch {
      setLoadError('We could not load the plans from the App Store. Check your connection and try again.');
      setCatalog([]);
      setOffers([]);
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

  function dismiss() {
    if (placement === 'post_onboarding' || nextStep === 'done') {
      // Home. replace so the paywall (and onboarding) are gone from the back stack.
      router.replace('/(tabs)/today');
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/today');
  }

  async function buy() {
    if (!chosenPlan || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMsg('');
    try {
      const r = await buyPlan(chosenPlan, { hasTrial: chosen?.hasTrial });
      if (r.ok) {
        // The store confirmed this purchase, so Pro is on even if the follow-up check is slow.
        const e = await syncEntitlements(set);
        await set((c) => ({ ent: mergeEntitlements(c.ent, { pro: true, reportBuyer: e.reportBuyer }) }));
        dismiss();
      } else if (!r.cancelled) setMsg(r.message ?? 'Purchase failed');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function doRestore() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMsg('');
    try {
      // Ank Pro belongs to the Apple ID, so no sign-in is needed. Only Complete Reports need the email account.
      const { answer, synced } = await restore();
      await set((c) => ({ ent: mergeEntitlements(c.ent, answer) }));
      const rep = auth.billingReady ? await restoreReports() : null;
      if (rep) await set((c) => applyRestored(c, rep));
      const parts = [
        answer.pro ? 'Ank Pro restored.' : '',
        rep?.profiles.length ? `${rep.profiles.length} Complete Report${rep.profiles.length > 1 ? 's' : ''} unlocked again.` : '',
        rep?.unused ? 'You have a Complete Report you have not used yet. Open Name Report to get it.' : '',
        !rep && auth.billingReady ? 'Could not reach our server to check your Complete Reports. Check your connection and restore again.' : '',
        !auth.billingReady ? 'To restore Complete Reports, sign in with your email below.' : '',
      ].filter(Boolean);
      if (!answer.pro) parts.unshift(synced && answer.pro === false ? 'No Ank Pro purchase was found for this Apple ID.' : 'The App Store did not finish the restore. Check your connection and try again.');
      setMsg(parts.join(' '));
    } catch {
      setMsg('Could not restore. Please try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const canPurchase = !!chosenPlan && !loadError;
  const cta = loadError ? 'Retry loading plans' : planCta(chosen, ready && canPurchase);
  const close = (
    <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={dismiss} hitSlop={8}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)' }}>
      <Text style={{ fontFamily: F.sansMed, color: C.text, fontSize: 22, lineHeight: 26 }}>✕</Text>
    </Pressable>
  );

  const yearly = offers.find((o) => o.key === 'annual');
  const trialLine = yearly?.hasTrial && yearly.trialLabel ? `${yearly.trialLabel}, then ${yearly.price} ${yearly.period}` : null;

  if (step === 'benefits') return (
    <Screen footer={
      <View style={{ gap: 10 }}>
        <Text accessibilityLabel="Trial offer" style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 15, lineHeight: 21, textAlign: 'center', opacity: ready ? 1 : 0.6 }}>{trialLine ?? (yearly ? `${yearly.price} ${yearly.period}` : ready ? 'Plans could not be loaded' : 'Loading prices from the App Store…')}</Text>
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
          {offers.map((o) => (
            <View key={o.key} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 15, lineHeight: 21 }}>{o.label}</Text>
              <Text style={{ fontFamily: F.sansSemi, color: C.gold, fontSize: 15, lineHeight: 21 }}>{`${o.price} ${o.period}`}</Text>
            </View>
          ))}
        </View>
        <P size={12}>{loadError ? loadError : ready ? 'Prices are shown in your local currency by the App Store. Cancel anytime in your App Store subscription settings.' : 'Updating prices from the App Store…'}</P>
      </Card>
    </Screen>
  );

  return (
    <Screen footer={
      <View style={{ gap: 10 }}>
        {busy ? <ActivityIndicator color={C.gold} /> : null}
        <Button
          title={cta}
          disabled={busy || !ready || (!canPurchase && !loadError)}
          onPress={loadError ? () => void loadCatalog() : buy}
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
      <P>Prices and any free trial come from the App Store. Subscriptions renew until you cancel. Lifetime is one payment.</P>
      {msg ? <Text accessibilityRole="alert" style={{ color: C.muted, fontFamily: F.sans, lineHeight: 20 }}>{msg}</Text> : null}
      {loadError ? (
        <Card gold>
          <P muted={false}>{loadError}</P>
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