import { goalLines } from '../logic/goal';
import { autoRenewDisclosure, normalizeEntry, paywallExit, planDetail, plansFromStore, trialLead, type DisplayPlan } from '../logic/paywall';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, H1, P, Screen } from '../components/ui';
import { useStore } from '../store';
import { useAuth } from '../services/auth';
import { restoreReports } from '../services/restoreReports';
import { buyPlan, proPlans, purchasesReady, refreshEntitlements, restore, type ProPlan } from '../services/purchases';
import { CONFIG } from '../config';
import { C, F } from '../theme';

// Custom paywall for the 4 Pro plans. Prices come from the RevenueCat "default" offering when it loads,
// and fall back to the USD amounts otherwise. Trial copy is always 7 days for Weekly, Monthly, and Yearly.
// The Name Report stays a separate purchase.
export default function Paywall() {
  const router = useRouter(); const { s, set } = useStore();
  const auth = useAuth();
  const entry = normalizeEntry(useLocalSearchParams<{ entry?: string | string[] }>().entry);
  const fromOnboarding = entry === 'onboarding';
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [plans, setPlans] = useState<ProPlan[]>(() => plansFromStore(null));
  const [pick, setPick] = useState<DisplayPlan['key']>('annual');
  useEffect(() => { let on = true; proPlans().then((p) => { if (on) setPlans(p); }); return () => { on = false; }; }, []);
  const selected = plans.find((p) => p.key === pick) ?? plans[0];

  function leave() {
    const exit = paywallExit(entry, router.canGoBack());
    if (exit.kind === 'back') router.back();
    else router.replace(exit.href);
  }
  async function apply() { const e = await refreshEntitlements(); if (e) set((c) => ({ ent: { pro: e.pro, reportBuyer: e.reportBuyer || c.ent.reportBuyer } })); return e; }
  async function buy() {
    if (!selected || inFlight.current) return;
    inFlight.current = true; setBusy(true); setMsg('');
    try {
      let pkg = plans.find((p) => p.key === selected.key)?.pkg;
      if (!pkg) {
        const fresh = await proPlans();
        setPlans(fresh);
        pkg = fresh.find((p) => p.key === selected.key)?.pkg;
      }
      if (!pkg) {
        setMsg(purchasesReady() ? 'That plan is not available from the store right now. Please try again.' : 'Purchases are not set up in this build yet.');
        return;
      }
      const r = await buyPlan(pkg);
      if (r.ok) { const e = await apply(); if (e?.pro) leave(); }
      else if (!r.cancelled) setMsg(r.message ?? 'Purchase failed');
    } catch (e: any) { setMsg(e?.message ?? 'Something went wrong. Please try again.'); }
    finally { inFlight.current = false; setBusy(false); }
  }
  async function doRestore() {
    if (!auth.account) { router.push('/account'); return; }
    if (!auth.billingReady) { setMsg('Connect your verified purchase account first. Open Manage account and retry.'); return; }
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setMsg('');
    try {
      const e = await restore();
      if (e) set((c) => ({ ent: { pro: e.pro, reportBuyer: e.reportBuyer || c.ent.reportBuyer } }));
      // Report access is a list of paid profiles, not a store flag, so rebuild it from the server's purchase ledger.
      const rep = await restoreReports(s);
      if (rep) { const { restoredCount, ...patch } = rep; set(patch); }
      const found = !!(e?.pro || e?.reportBuyer || rep?.restoredCount || rep?.unusedReports);
      const parts = [e?.pro ? 'Ank Pro restored.' : '', rep?.restoredCount ? `${rep.restoredCount} Complete Report${rep.restoredCount > 1 ? 's' : ''} unlocked again.` : '', rep?.unusedReports ? 'You have a Complete Report you have not used yet. Open Name Report to get it.' : '', !rep && e?.reportBuyer ? 'Could not reach our server to unlock your reports. Check your connection and restore again.' : ''].filter(Boolean);
      setMsg(parts.length ? parts.join(' ') : found ? 'Purchases restored.' : 'No purchases found to restore.');
      if (fromOnboarding && e?.pro) leave();
    } catch { setMsg('Could not restore. Please try again.'); } finally { inFlight.current = false; setBusy(false); }
  }
  // Do not open a purchase sheet automatically when the user came here to restore.
  return (
    <Screen>
      <H1>Ank Pro</H1>
      {goalLines(s.onb?.goal) ? <P muted={false}>{goalLines(s.onb?.goal)!.pro}</P> : null}
      <P>Unlimited checks for every profile. Weekly, Monthly, and Yearly start with a 7-day free trial. Lifetime is a one-time purchase.</P>
      {busy ? <ActivityIndicator color={C.gold} /> : null}
      {msg ? <Text accessibilityRole="alert" style={{ color: C.muted, fontFamily: F.sans }}>{msg}</Text> : null}
      {plans.map((p) => {
        const on = p.key === pick;
        return (
          <Pressable key={p.key} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${p.label}, ${p.priceString}, ${planDetail(p)}`} onPress={() => setPick(p.key)} style={{ borderWidth: 1, borderColor: on ? C.gold : C.border, borderRadius: 14, padding: 14, backgroundColor: C.card }}>
            <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16 }}>{p.label} · {p.priceString}</Text>
            <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 13 }}>{planDetail(p)}</Text>
          </Pressable>
        );
      })}
      {selected ? <P muted={false} size={14}>{trialLead(selected)}</P> : null}
      <P size={13}>{autoRenewDisclosure()}</P>
      <Button title={selected?.trialDays ? 'Start 7-day free trial' : 'Buy Lifetime'} disabled={busy || !selected} onPress={buy} />
      <Button kind="ghost" title="Restore Purchases" disabled={busy} onPress={doRestore} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 20 }}>
        <LegalLink title="Privacy Policy" url={CONFIG.privacyUrl} />
        <LegalLink title="Terms of Use" url={CONFIG.termsUrl} />
      </View>
      <Button kind="ghost" title={auth.account ? 'Manage account' : 'Sign in to restore reports'} disabled={busy} onPress={() => router.push('/account')} />
      {fromOnboarding ? <P size={13}>Close to continue with your free check. You can subscribe later.</P> : null}
      <Button kind="ghost" title="Close" disabled={busy} onPress={leave} />
    </Screen>
  );
}

function LegalLink({ title, url }: { title: string; url: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={title} onPress={() => Linking.openURL(url)} style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.sansMed, fontSize: 15, color: C.gold, textDecorationLine: 'underline' }}>{title}</Text>
    </Pressable>
  );
}
