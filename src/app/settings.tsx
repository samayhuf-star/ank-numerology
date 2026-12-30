import React, { useState } from 'react';
import { Linking, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { setPushConsent } from '../services/push';
import { Button, Card, Chip, H1, P, Picker, Screen } from '../components/ui';
import { useStore, freshState, type Notif } from '../store';
import { LANGUAGES } from '../i18n/languages';
import { coverage } from '../i18n';
import { requestPermission, cancelAllReminders } from '../services/notifications';
import { CONFIG } from '../config';
import { C, F } from '../theme';

export default function Settings() {
  const router = useRouter(); const { s, set } = useStore();
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hh, mm] = s.notif.time.split(':');
  async function removeData() {
    setBusy(true); setError('');
    try {
      await cancelAllReminders();
      if (!(await set((cur) => freshState(cur.ent.pro)))) { setError('The deletion has not been saved yet. Retry the save notice before closing Ank.'); return; }
      router.replace('/onboarding');
    } catch { setError('We couldn’t clear reminders. Your saved profiles have not been removed. Try again.'); }
    finally { setBusy(false); }
  }
  const enabling = (p: Partial<Notif>) => !!(p.daily || p.practice || p.weekly || p.yearNote || p.tips === 'yes');
  const [blocked, setBlocked] = useState(false);
  const setNotif = async (p: Partial<Notif>) => {
    if (enabling(p)) {
      const allowed = await requestPermission().catch(() => false);
      setBlocked(!allowed);
      if (!allowed) return;
    }
    await set((cur) => ({ notif: { ...cur.notif, ...p } }));
    if (p.tips) setPushConsent(p.tips === 'yes');
  };
  const allOn = s.notif.daily && s.notif.practice && s.notif.weekly && s.notif.yearNote;
  const anyOn = s.notif.daily || s.notif.practice || s.notif.weekly || s.notif.yearNote;
  return (
    <Screen>
      <H1>Settings</H1>
      <Card>
        <P muted={false}>Profiles</P>
        <P>{`${s.profiles.length} saved on this device. Switch, add or remove a birth chart without an account.`}</P>
        <Button title="Manage profiles" onPress={() => router.push('/profiles')} />
      </Card>
      <Card>
        <P muted={false}>Your report account</P>
        <P>Verify your email to buy and restore reports. Free readings remain available without signing in.</P>
        <Button title="Manage email sign-in" onPress={() => router.push('/account')} />
      </Card>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16, lineHeight: 22 }}>All local reminders</Text>
            <P size={13}>Turns the four numerology notes on or off together. Each one can still be changed on its own.</P>
          </View>
          <Switch accessibilityLabel="All local reminders" value={allOn} onValueChange={(v) => setNotif({ daily: v, practice: v, weekly: v, yearNote: v })} trackColor={{ true: C.gold, false: C.soft }} />
        </View>
        <Toggle label="Your Day Today" body="Personal Day, a benefit and a caution, and today’s lucky colour." on={s.notif.daily} onChange={(v) => setNotif({ daily: v })} />
        <Toggle label="Missing-number practice" body="A gentle note about one missing Lo Shu digit, a few times a week." on={s.notif.practice} onChange={(v) => setNotif({ practice: v })} />
        <Toggle label="Weekly forecast" body="A Sunday preview of the week ahead, shortly after your reminder time." on={s.notif.weekly} onChange={(v) => setNotif({ weekly: v })} />
        <Toggle label="Personal Year note" body="A short reflection on the 1st of each month." on={s.notif.yearNote} onChange={(v) => setNotif({ yearNote: v })} />
        <Toggle label="Name Report tips and offers" body="Optional notes about the Name Report. They stop after you buy it." on={s.notif.tips === 'yes'} onChange={(v) => setNotif({ tips: v ? 'yes' : 'no' })} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Picker label="Hour (24h)" value={hh || '08'} options={Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))} onChange={(v) => setNotif({ time: `${v}:${mm || '00'}` })} />
          <Picker label="Minute" value={mm || '00'} options={Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'))} onChange={(v) => setNotif({ time: `${hh || '08'}:${v}` })} />
        </View>
        {blocked ? <><Text accessibilityRole="alert" style={{ color: C.warn, fontFamily: F.sans, lineHeight: 20 }}>Notifications are turned off for Ank. Allow them in your phone’s settings, then try again.</Text><Button kind="ghost" title="Open phone settings" onPress={() => { void Linking.openSettings(); }} /></> : null}
        <P size={12}>Scheduled on this device only. Nothing in these reminders is sent to a server. Default time is 8:00.</P>
        {anyOn && !allOn ? <Button kind="ghost" title="Turn off all local reminders" onPress={() => setNotif({ daily: false, practice: false, weekly: false, yearNote: false })} /> : null}
      </Card>
      <Text style={{ fontFamily: F.sansSemi, color: C.muted }}>Language</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{LANGUAGES.map((l) => <Chip key={l.code} label={l.native} on={s.language === l.code} onPress={() => set({ language: l.code })} />)}</View>
      {coverage(s.language) < 1 ? <Text style={{ color: C.muted, fontSize: 12, lineHeight: 17, fontFamily: F.sans }}>App screens for this language are still being translated and show in English for now. You can still order your Name Report in it where available.</Text> : null}
      <P size={12}>Right-to-left languages apply fully after you restart the app.</P>
      <Button kind="ghost" title="Upgrade / Go Pro" onPress={() => router.push('/paywall?placement=settings')} />
      <Button kind="ghost" title="Privacy Policy" onPress={() => Linking.openURL(CONFIG.privacyUrl)} />
      <Button kind="ghost" title="Terms of Use" onPress={() => Linking.openURL(CONFIG.termsUrl)} />
      <Button kind="ghost" title="Contact support" onPress={() => Linking.openURL(`mailto:${CONFIG.supportEmail}`)} />
      {deleting ? <Card><P muted={false}>Delete all profiles and local history?</P><P>This also removes pending email orders from this phone and cancels its reminders. It does not cancel your App Store subscription or delete purchase records held by the report service.</P>
        {error ? <Text accessibilityRole="alert" style={{ color: C.warn, lineHeight: 20 }}>{error}</Text> : null}
        <Button title={busy ? 'Deleting…' : 'Yes, delete local data'} disabled={busy} onPress={removeData} />
        <Button kind="ghost" title="Keep my data" disabled={busy} onPress={() => setDeleting(false)} /></Card> : <Button kind="ghost" title="Delete my data on this device" onPress={() => setDeleting(true)} />}
    </Screen>
  );
}

function Toggle({ label, body, on, onChange }: { label: string; body: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8 }}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16, lineHeight: 22 }}>{label}</Text>
        <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 13, lineHeight: 18 }}>{body}</Text>
      </View>
      <Switch accessibilityLabel={label} value={on} onValueChange={onChange} trackColor={{ true: C.gold, false: C.soft }} />
    </View>
  );
}
