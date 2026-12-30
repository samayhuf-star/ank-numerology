import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card, Eyebrow, Field, H1, P, Screen, Table } from '../../components/ui';
import { LockIcon } from '../../components/TabIcon';
import { useStore } from '../../store';
import { nameReport, checkSpelling } from '../../engine/nameReport';
import { canCheck, recordCheck } from '../../logic/entitlements';
import { daysIndex } from '../../engine/cycles';
import { C, F } from '../../theme';
import { isNameOk } from '../../logic/onboardingFlow';
import { proFeatureRoute } from '../../logic/paywall';
import { nameComparison, type NameComparison } from '../../engine/nameLetters';

export default function Names() {
  const router = useRouter(); const { s, set, active } = useStore();
  const [spell, setSpell] = useState(''); const [checked, setChecked] = useState<{ for: string; out: ReturnType<typeof checkSpelling> } | null>(null);
  if (!active) return null;
  // A result belongs to the birth date it was checked against. Hide it after switching or editing the profile.
  const birthKey = `${active.id}-${active.day}-${active.month}-${active.year}`;
  const out = checked?.for === birthKey ? checked.out : null;
  const spellOk = isNameOk(spell);
  const paid = s.paidProfiles.includes(active.id);
  const today = daysIndex(new Date());
  const gate = canCheck(s.ent, s.usage, today);

  const nameGate = proFeatureRoute('names', { pro: s.ent.pro, reportForProfile: paid, profileCount: s.profiles.length });
  if (nameGate) return (
    <Screen edges={['top']}><Eyebrow>Names</Eyebrow><H1>Is your name working for you?</H1>
      <Card style={{ opacity: 0.85 }}><P>Name number, spelling options and what to change appear here.</P></Card>
      <Pressable accessibilityRole="button" accessibilityLabel="Unlock the name checker" onPress={() => router.push(nameGate as '/paywall')} style={{ alignItems: 'center', paddingVertical: 8 }}><LockIcon size={32} /></Pressable>
      <Button title="Unlock the name checker" onPress={() => router.push(nameGate as '/paywall')} />
      <Button kind="ghost" title="Get the Name Report" onPress={() => router.push('/name-report')} /></Screen>);

  const base = nameReport(active.name, active.day, active.month, active.year);
  function run() {
    if (!gate.allowed) { router.push('/limit'); return; }
    if (!spellOk) return;
    setChecked({ for: birthKey, out: checkSpelling(spell, active!.day, active!.month, active!.year) });
    set({ usage: recordCheck(s.ent, s.usage, today) });
  }
  const current = nameComparison(base.current.spelling);
  const tried = out ? nameComparison(out.spelling) : null;
  return (
    <Screen edges={['top']}><Eyebrow>Names</Eyebrow><H1>Name check</H1>
      <Card gold>
        <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 12, lineHeight: 16 }}>Your name today</Text>
        <Text style={{ fontFamily: F.serif, fontSize: 26, lineHeight: 32, color: C.text }}>{base.current.spelling}</Text>
        <Text style={{ fontFamily: F.sansSemi, color: C.gold, fontSize: 15, lineHeight: 20 }}>{`Name number ${base.current.number}${base.current.compound ? ` (from ${base.current.compound})` : ''}`}</Text>
        <P size={13}>{base.verdict === 'keep' ? 'Your name number matches your birth numbers. Keeping this spelling is reasonable.' : 'Your name number does not match your birth numbers. Compare the spellings below.'}</P>
      </Card>
      <Systems name={base.current.spelling} comparison={current} />
      <Table head={['Spelling', 'No.', 'Notes']} widths={[2, 0.6, 1.6]} rows={base.options.map((o) => [o.spelling, o.number, [o.matchesMulank && 'Matches Mulank', o.matchesBhagyank && 'Matches Bhagyank', o.addsMissing.length && `Adds ${o.addsMissing[0]}`].filter(Boolean).join(', ') || '-'])} />
      <Field label="Try your own spelling" value={spell} onChangeText={setSpell} autoCapitalize="words" />
      {out && tried ? (
        <Card>
          <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16, lineHeight: 22 }}>{`${out.spelling}: number ${out.number}`}</Text>
          <P size={13}>{[out.matchesMulank && 'Matches your Mulank.', out.matchesBhagyank && 'Matches your Bhagyank.', out.addsMissing.length && `Adds missing digit ${out.addsMissing[0]}.`].filter(Boolean).join(' ') || 'No match with your birth numbers.'}</P>
          <Systems name={out.spelling} comparison={tried} />
        </Card>
      ) : null}
      <Button title={!spellOk ? 'Enter a spelling (A to Z)' : gate.allowed ? 'Check spelling' : 'No checks left today'} disabled={!spellOk} onPress={run} />
      {gate.allowed && gate.remaining !== null ? <P size={12}>{`${gate.remaining} checks left today`}</P> : null}
    </Screen>
  );
}

function Systems({ name, comparison }: { name: string; comparison: NameComparison }) {
  const rows = [
    { title: 'Chaldean', reduced: comparison.chaldean.reduced, compound: comparison.chaldean.compound },
    { title: 'Western', reduced: comparison.western.reduced, compound: comparison.western.compound },
  ];
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {rows.map((row) => (
          <Card key={row.title} style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 12, lineHeight: 16 }}>{row.title}</Text>
            <Text style={{ fontFamily: F.serif, color: C.gold, fontSize: 32, lineHeight: 40 }}>{row.reduced}</Text>
            <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 12, lineHeight: 16 }}>{row.compound ? `Compound ${row.compound}` : 'Single total'}</Text>
          </Card>
        ))}
      </View>
      <P size={13}>{comparison.alignment}</P>
      <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 14, lineHeight: 20 }}>{`Letters in ${name}`}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {comparison.letters.map((letter, i) => (
          <View key={`${letter.letter}-${i}`} style={{ minWidth: 52, borderRadius: 14, borderWidth: 1, borderColor: C.goldLine, backgroundColor: C.cardElevated, paddingVertical: 8, paddingHorizontal: 8, alignItems: 'center', gap: 2 }}>
            <Text style={{ fontFamily: F.serif, color: C.text, fontSize: 18, lineHeight: 22 }}>{letter.letter}</Text>
            <Text style={{ fontFamily: F.sans, color: C.goldSoft, fontSize: 11, lineHeight: 14 }}>{`Ch ${letter.chaldean}`}</Text>
            <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 11, lineHeight: 14 }}>{`W ${letter.western}`}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
