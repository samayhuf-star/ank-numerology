import { goalLines } from '../logic/goal';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card, Eyebrow, H1, P, Screen } from '../components/ui';
import { useStore } from '../store';
import { useAuth } from '../services/auth';
import { restoreReports } from '../services/restoreReports';
import { buyPlan, proPlans, purchasesReady, refreshEntitlements, restore, showProPaywall, type ProPlan } from '../services/purchases';
import { CONFIG } from '../config';
import { C, F } from '../theme';

const BENEFITS = [
  'Unlimited checks for every profile',
  'Lo Shu grid, planes and both name systems',
  'Forecasts and your Personal Year',
  'Morning reminders that stay on this device',
  'No ads. Readings do not need an account',
];

const FALLBACK = [
  { key: 'weekly', label: 'Weekly', period: 'per week', trial: true },
  { key: 'monthly', label: 'Monthly', period: 'per month', trial: true },
  { key: 'annual', label: 'Yearly', period: 'per year', trial: true },
  { key: 'lifetime', label: 'Lifetime', period: 'one-time, yours to keep', trial: false },
] as const;

function trialLabel(plan: ProPlan): string | null {
  const intro = plan.pkg.product.introPrice;
  if (!intro || intro.price !== 0) return null;
  const unit = String(intro.periodUnit).toLowerCase();
  const n = intro.periodNumberOfUnits;
  if (unit.startsWith('day') && n === 7) return '7-day free trial';
  return `${n} ${unit} free trial`;
}

function Badge({ children }: { children: string }) {
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: 'rgba(232,185,96,0.16)', borderColor: C.goldLine, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text style={{ fontFamily: F.sansSemi, color: C.goldSoft, fontSize: 12, lineHeight: 16 }}>{children}</Text>
    </View>
  );
}

// Pro plans: weekly, monthly, annual and lifetime from the RevenueCat "default" offering (RevenueCat's own paywall
// is the fallback when the offering can't be loaded). The Name Report stays a separate consumable. Restore is always available.
export default function Paywall() {
  const router = useRouter(); const { s, set } = useStore();
  const auth = useAuth();
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [plans, setPlans] = useState<ProPlan[]>([]); const [pick, setPick] = useState<ProPlan['key']>('annual');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    proPlans().then((p) => {
      if (!on) return;
      setPlans(p);
      if (p.length && !p.some((x) => x.key === 'annual')) setPick(p[0].key);
    }).finally(() => { if (on) setReady(true); });
    return () => { on = false; };
  }, []);
  async function buy() {
    const plan = plans.find((p) => p.key === pick); if (!plan || inFlight.current) return;
    inFlight.current = true; setBusy(true); setMsg('');
    try { const r = await buyPlan(plan.pkg); if (r.ok) { const e = await apply(); if (e?.pro) router.back(); } else if (!r.cancelled) setMsg(r.message ?? 'Purchase failed'); }
    finally { inFlight.current = false; setBusy(false); }
  }
  async function apply() { const e = await refreshEntitlements(); if (e) set((c) => ({ ent: { pro: e.pro, reportBuyer: e.reportBuyer || c.ent.reportBuyer } })); return e; }
  async function open() {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setMsg('');
    try { if (!purchasesReady()) { setMsg('Purchases are not set up in this build yet.'); return; } await showProPaywall(); const e = await apply(); if (e?.pro) router.back(); }
    catch (e: any) { setMsg(e?.message ?? 'Something went wrong. Please try again.'); } finally { inFlight.current = false; setBusy(false); }
  }
  async function doRestore() {
    if (!auth.account) { router.push('/account'); return; }
    if (!auth.billingReady) { setMsg('Connect your verified purchase account first. Open Manage account and retry.'); return; }
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setMsg('');
    try {
      const e = await restore();
      if (e) set((c) => ({ ent: { pro: e.pro, reportBuyer: e.reportBuyer || c.ent.reportBuyer } }));
      const rep = await restoreReports(s);
      if (rep) { const { restoredCount, ...patch } = rep; set(patch); }
      const found = !!(e?.pro || e?.reportBuyer || rep?.restoredCount || rep?.unusedReports);
      const parts = [e?.pro ? 'Ank Pro restored.' : '', rep?.restoredCount ? `${rep.restoredCount} Complete Report${rep.restoredCount > 1 ? 's' : ''} unlocked again.` : '', rep?.unusedReports ? 'You have a Complete Report you have not used yet. Open Name Report to get it.' : '', !rep && e?.reportBuyer ? 'Could not reach our server to unlock your reports. Check your connection and restore again.' : ''].filter(Boolean);
      setMsg(parts.length ? parts.join(' ') : found ? 'Purchases restored.' : 'No purchases found to restore.');
    } catch { setMsg('Could not restore. Please try again.'); } finally { inFlight.current = false; setBusy(false); }
  }
  const chosen = plans.find((p) => p.key === pick);
  const cta = !ready ? 'Loading plans' : plans.length ? (pick === 'lifetime' ? 'Buy Lifetime' : chosen && trialLabel(chosen) ? 'Start free trial' : 'Continue') : 'See Pro plans';
  return (
    <Screen footer={
      <View style={{ gap: 10 }}>
        {busy ? <ActivityIndicator color={C.gold} /> : null}
        <Button title={cta} disabled={busy || !ready} onPress={plans.length ? buy : open} />
        <Button kind="ghost" title="Restore Purchases" disabled={busy} onPress={doRestore} />
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16, flexWrap: 'wrap' }}>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(CONFIG.termsUrl)}><Text style={{ fontFamily: F.sansMed, color: C.goldSoft, fontSize: 13, lineHeight: 18 }}>Terms</Text></Pressable>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(CONFIG.privacyUrl)}><Text style={{ fontFamily: F.sansMed, color: C.goldSoft, fontSize: 13, lineHeight: 18 }}>Privacy</Text></Pressable>
        </View>
      </View>
    }>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <Eyebrow>Ank Pro</Eyebrow>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()}><Text style={{ fontFamily: F.sansMed, color: C.muted, fontSize: 15 }}>Close</Text></Pressable>
      </View>
      <H1>The full chart, in gold and quiet.</H1>
      {s.ent.pro ? <Card gold><P muted={false}>Ank Pro is active on this Apple ID.</P></Card> : null}
      {goalLines(s.onb?.goal) ? <P muted={false}>{goalLines(s.onb?.goal)!.pro}</P> : null}
      <P>See the current App Store price, billing period and any trial you are eligible for before you confirm. Cancel in your App Store subscription settings.</P>
      <Card>
        {BENEFITS.map((line) => <P key={line} muted={false}>{`•  ${line}`}</P>)}
      </Card>
      {msg ? <Text accessibilityRole="alert" style={{ color: C.muted, fontFamily: F.sans, lineHeight: 20 }}>{msg}</Text> : null}
      {!ready ? <ActivityIndicator color={C.gold} /> : plans.length ? plans.map((p) => {
        const on = p.key === pick;
        const intro = trialLabel(p);
        const period = p.key === 'lifetime' ? 'one-time, yours to keep' : p.key === 'annual' ? 'per year' : p.key === 'monthly' ? 'per month' : 'per week';
        return (
          <Pressable key={p.key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setPick(p.key)}
            style={{ borderWidth: on ? 1.5 : 1, borderColor: on ? C.gold : C.goldLine, borderRadius: 22, padding: 16, backgroundColor: on ? C.cardElevated : C.card, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 17, lineHeight: 22 }}>{p.label}</Text>
                <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 13, lineHeight: 18 }}>{period}</Text>
              </View>
              <Text style={{ fontFamily: F.serif, color: C.gold, fontSize: 22, lineHeight: 28, flexShrink: 1, textAlign: 'right' }}>{p.pkg.product.priceString}</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {intro ? <Badge>{intro}</Badge> : null}
              {p.key === 'annual' ? <Badge>Best value</Badge> : null}
            </View>
          </Pressable>
        );
      }) : (
        <>
          <P size={13}>Plans could not be loaded just now. Prices stay with the App Store, and a 7-day free trial shows there when you are eligible.</P>
          {FALLBACK.map((p) => (
            <View key={p.key} style={{ borderWidth: 1, borderColor: C.goldLine, borderRadius: 22, padding: 16, backgroundColor: C.card, gap: 8 }}>
              <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 17, lineHeight: 22 }}>{p.label}</Text>
              <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 13, lineHeight: 18 }}>{`${p.period} · price in the App Store`}</Text>
              {p.trial ? <Badge>7-day free trial where eligible</Badge> : null}
            </View>
          ))}
        </>
      )}
      <Button kind="ghost" title={auth.account ? 'Manage account' : 'Sign in to restore reports'} disabled={busy} onPress={() => router.push('/account')} />
    </Screen>
  );
}
