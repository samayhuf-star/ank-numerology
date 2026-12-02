import { goalLines } from '../logic/goal';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Eyebrow, H1, P, Screen } from '../components/ui';
import { useStore } from '../store';
import { useAuth } from '../services/auth';
import { restoreReports } from '../services/restoreReports';
import { buyPlan, proPlans, purchasesReady, refreshEntitlements, restore, showProPaywall, type ProPlan } from '../services/purchases';
import { CONFIG } from '../config';
import { C, F } from '../theme';
import {
  BENEFITS, defaultPlan, headlineFor, offersForVariant, offersFromStore, PAYWALL_CLOSE_DELAY_MS, planCta, type PlanKey, type PlanOffer, type StorePlan,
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
    const intro = p.pkg.product.introPrice;
    return {
      key: p.key, label: p.label, price: p.pkg.product.priceString, amount: p.pkg.product.price,
      intro: intro ? { price: intro.price, periodUnit: String(intro.periodUnit), periodNumberOfUnits: intro.periodNumberOfUnits } : null,
    };
  });
}

// Two-step Ank Pro paywall. Live prices come from the RevenueCat "default" offering.
// The Name Report stays a separate consumable. Restore is always available on the pricing step.
export default function Paywall() {
  const router = useRouter(); const { s, set } = useStore();
  const auth = useAuth();
  const params = useLocalSearchParams<{ reason?: string | string[]; plan?: string | string[]; next?: string | string[] }>();
  const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
  const reason = one(params.reason);
  const variant = one(params.plan) === 'lifetime' ? 'lifetime' : 'main';
  // After onboarding the paywall leads into the free reading; elsewhere it returns to where it was opened.
  const toResult = one(params.next) === 'result';
  const copy = variant === 'lifetime'
    ? { title: 'Ank Pro for life', body: 'Pay once and stop renewing. After upgrading, cancel your current plan in your App Store subscription settings.' }
    : headlineFor(reason);
  const [step, setStep] = useState<'benefits' | 'pricing'>(variant === 'lifetime' ? 'pricing' : 'benefits');
  const [canClose, setCanClose] = useState(false);
  useEffect(() => { const t = setTimeout(() => setCanClose(true), PAYWALL_CLOSE_DELAY_MS); return () => clearTimeout(t); }, []);
  const leave = () => { if (toResult) router.replace('/result'); else router.back(); };
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [catalog, setCatalog] = useState<ProPlan[]>([]);
  const [offers, setOffers] = useState<PlanOffer[]>([]);
  const [pick, setPick] = useState<PlanKey>('annual');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    proPlans().then((p) => {
      if (!on) return;
      const next = offersForVariant(offersFromStore(storePlans(p)), variant);
      setCatalog(p);
      setOffers(next);
      setPick(defaultPlan(next));
    }).finally(() => { if (on) setReady(true); });
    return () => { on = false; };
  }, [variant]);
  const chosen = offers.find((p) => p.key === pick) ?? offers[0];
  const chosenPkg = catalog.find((p) => p.key === chosen?.key);
  async function buy() {
    if (!chosenPkg || inFlight.current) return;
    inFlight.current = true; setBusy(true); setMsg('');
    try { const r = await buyPlan(chosenPkg.pkg); if (r.ok) { const e = await apply(); if (e?.pro) leave(); } else if (!r.cancelled) setMsg(r.message ?? 'Purchase failed'); }
    finally { inFlight.current = false; setBusy(false); }
  }
  async function apply() { const e = await refreshEntitlements(); if (e) set((c) => ({ ent: { pro: e.pro, lifetime: e.lifetime, reportBuyer: e.reportBuyer || c.ent.reportBuyer } })); return e; }
  async function openStore() {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setMsg('');
    try { if (!purchasesReady()) { setMsg('Purchases are not set up in this build yet.'); return; } await showProPaywall(); const e = await apply(); if (e?.pro) leave(); }
    catch (e: unknown) { setMsg(e instanceof Error ? e.message : 'Something went wrong. Please try again.'); } finally { inFlight.current = false; setBusy(false); }
  }
  async function doRestore() {
    if (!auth.account) { router.push('/account'); return; }
    if (!auth.billingReady) { setMsg('Connect your verified purchase account first. Open Manage account and retry.'); return; }
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setMsg('');
    try {
      const e = await restore();
      if (e) set((c) => ({ ent: { pro: e.pro, lifetime: e.lifetime, reportBuyer: e.reportBuyer || c.ent.reportBuyer } }));
      const rep = await restoreReports(s);
      if (rep) { const { restoredCount, ...patch } = rep; set(patch); }
      const found = !!(e?.pro || e?.reportBuyer || rep?.restoredCount || rep?.unusedReports);
      const parts = [e?.pro ? 'Ank Pro restored.' : '', rep?.restoredCount ? `${rep.restoredCount} Complete Report${rep.restoredCount > 1 ? 's' : ''} unlocked again.` : '', rep?.unusedReports ? 'You have a Complete Report you have not used yet. Open Name Report to get it.' : '', !rep && e?.reportBuyer ? 'Could not reach our server to unlock your reports. Check your connection and restore again.' : ''].filter(Boolean);
      setMsg(parts.length ? parts.join(' ') : found ? 'Purchases restored.' : 'No purchases found to restore.');
    } catch { setMsg('Could not restore. Please try again.'); } finally { inFlight.current = false; setBusy(false); }
  }
  const cta = planCta(chosen, ready);
  const close = canClose ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={leave} hitSlop={14}>
      <Text style={{ fontFamily: F.sansMed, color: C.muted, fontSize: 18, lineHeight: 22 }}>✕</Text>
    </Pressable>
  ) : <View style={{ width: 18 }} />;

  if (step === 'benefits') return (
    <Screen footer={
      <View style={{ gap: 10 }}>
        <Button title="Continue" onPress={() => setStep('pricing')} />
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
    </Screen>
  );

  return (
    <Screen footer={
      <View style={{ gap: 10 }}>
        {busy ? <ActivityIndicator color={C.gold} /> : null}
        <Button title={cta} disabled={busy || !ready} onPress={chosenPkg ? buy : openStore} />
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
      <H1>{variant === 'lifetime' ? copy.title : 'Choose a plan'}</H1>
      <P>{variant === 'lifetime' ? 'One payment. No renewal.' : 'Prices and any free trial come from the App Store for your region. Yearly is selected.'}</P>
      {msg ? <Text accessibilityRole="alert" style={{ color: C.muted, fontFamily: F.sans, lineHeight: 20 }}>{msg}</Text> : null}
      {!ready ? <ActivityIndicator color={C.gold} /> : offers.map((p) => {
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
      {!ready || catalog.length ? null : <P size={13}>Store prices could not be loaded. These are the usual prices. Confirm the charge in the App Store before you subscribe.</P>}
      <Button kind="ghost" title={auth.account ? 'Manage account' : 'Sign in to restore reports'} disabled={busy} onPress={() => router.push('/account')} />
    </Screen>
  );
}
