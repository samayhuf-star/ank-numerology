import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BirthFields } from '../components/BirthFields';
import { Button, Card, Eyebrow, Field, H1, P, Screen } from '../components/ui';
import { useStore, type Profile } from '../store';
import { isValidDate, mulank } from '../engine/numerology';
import { t } from '../i18n';
import { C, F } from '../theme';
import { proFeatureRoute } from '../logic/paywall';

export default function Profiles() {
  const router = useRouter();
  const { s, set, active } = useStore();
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [d, setD] = useState(''); const [m, setM] = useState(''); const [y, setY] = useState('');
  const [tried, setTried] = useState(false);
  const [openForm, setOpenForm] = useState(s.profiles.length === 0);
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const L = (k: Parameters<typeof t>[1]) => t(s.language, k);
  const day = parseInt(d, 10), month = parseInt(m, 10), year = parseInt(y, 10);
  const dateOk = isValidDate(day, month, year) && year >= 1900 && year <= new Date().getFullYear();
  const nameOk = name.replace(/[^A-Za-z]/g, '').length >= 2;
  const dim = (month >= 1 && month <= 12 && year >= 1900) ? new Date(Date.UTC(year, month, 0)).getUTCDate() : 31;
  const dobErr = (tried && !dateOk) ? {
    day: !d ? L('dob.pickDay') : (day > dim ? L('dob.error') : undefined),
    month: !m ? L('dob.pickMonth') : undefined,
    year: !y ? L('dob.pickYear') : (dateOk ? undefined : L('dob.error')),
  } : {};

  function beginAdd() {
    const gate = proFeatureRoute('second-profile', { pro: s.ent.pro, reportForProfile: false, profileCount: s.profiles.length });
    if (gate) { router.push(gate as '/paywall'); return; }
    setEditing(null); setName(''); setD(''); setM(''); setY(''); setTried(false); setOpenForm(true);
  }
  function beginEdit(p: Profile) {
    setEditing(p.id); setName(p.name); setD(String(p.day)); setM(String(p.month)); setY(String(p.year)); setTried(false); setOpenForm(true);
  }
  async function save() {
    if (!nameOk || !dateOk) { setTried(true); return; }
    const next = { name: name.trim(), day, month, year };
    if (editing) {
      await set({ profiles: s.profiles.map((p) => p.id === editing ? { ...p, ...next } : p) });
    } else {
      const id = `p${Date.now()}`;
      await set({ profiles: [...s.profiles, { id, ...next }], activeId: id });
    }
    setOpenForm(false); setTried(false);
  }
  async function remove(id: string) {
    if (s.profiles.length <= 1) return;
    const profiles = s.profiles.filter((p) => p.id !== id);
    await set({ profiles, activeId: s.activeId === id ? profiles[0].id : s.activeId });
  }

  return (
    <Screen>
      <Eyebrow>Profiles</Eyebrow>
      <H1>People on this device</H1>
      <P>Each profile keeps its own birth date. The active one drives Today, the grid and your reminders.</P>
      {s.profiles.map((p) => {
        const on = p.id === active?.id;
        return (
          <Card key={p.id} gold={on}>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => set({ activeId: p.id })}>
              <Text style={{ fontFamily: F.serif, color: C.text, fontSize: 22, lineHeight: 28 }}>{p.name}</Text>
              <P size={13}>{`${p.day}/${p.month}/${p.year} · Mulank ${mulank(p.day)}${on ? ' · Active' : ''}`}</P>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Button kind="ghost" title={on ? 'Active' : 'Use this chart'} onPress={() => set({ activeId: p.id })} /></View>
              <View style={{ flex: 1 }}><Button kind="ghost" title="Edit" onPress={() => beginEdit(p)} /></View>
            </View>
            {s.profiles.length > 1 ? (pendingRemove === p.id ? (
              <>
                <P muted={false}>{`Remove ${p.name} from this device?`}</P>
                <Button title="Remove profile" onPress={() => { void remove(p.id); setPendingRemove(null); }} />
                <Button kind="ghost" title="Keep profile" onPress={() => setPendingRemove(null)} />
              </>
            ) : <Button kind="ghost" title="Remove from this device" onPress={() => setPendingRemove(p.id)} />) : <P size={12}>Keep at least one profile. Delete all local data from Settings if you want a fresh start.</P>}
          </Card>
        );
      })}
      {openForm ? (
        <Card>
          <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16, lineHeight: 22 }}>{editing ? 'Edit profile' : 'Add a profile'}</Text>
          <Field label={L('name.field')} value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" />
          {tried && !nameOk ? <Text accessibilityRole="alert" style={{ color: C.warn, fontFamily: F.sans }}>{L('name.hint')}</Text> : null}
          <BirthFields d={d} m={m} y={y} setD={setD} setM={setM} setY={setY} lang={s.language} errors={dobErr} labels={{ day: L('dob.day'), month: L('dob.month'), year: L('dob.year') }} />
          {tried && !dateOk ? <Text accessibilityRole="alert" style={{ color: C.warn, fontFamily: F.sansSemi }}>{L('dob.fix')}</Text> : null}
          <Button title={editing ? 'Save profile' : 'Add profile'} onPress={save} />
          <Button kind="ghost" title="Cancel" onPress={() => { setOpenForm(false); setTried(false); }} />
        </Card>
      ) : <Button title="Add a profile" onPress={beginAdd} />}
      <Button kind="ghost" title="Back" onPress={() => router.back()} />
    </Screen>
  );
}
