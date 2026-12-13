import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Card, Eyebrow, H1, H2, LoShuGridView, P, Screen, Tile } from '../../components/ui';
import { NameReportBanner } from '../../components/Banner';
import { useStore } from '../../store';
import { reading } from '../../engine/reading';
import { chaldeanName, lifePath, pythagoreanName } from '../../engine/numerology';
import { bhagyankWorking, mulankWorking, personalYearWorking } from '../../engine/coreNumbers';
import { DIGIT_HAVE, DIGIT_MISSING } from '../../content/en';
import { NativeAdCard } from '../../ads/NativeAdCard';
import { C, F } from '../../theme';

const STATUS = { complete: 'Complete', partial: 'Partial', empty: 'Open' } as const;

export default function Chart() {
  const { s, active } = useStore();
  const [lineId, setLineId] = useState<string | null>('thinking');
  if (!active) return null;
  const r = reading(active, new Date());
  const ch = chaldeanName(active.name);
  const west = pythagoreanName(active.name);
  const path = lifePath(active.day, active.month, active.year);
  const selected = r.lines.find((l) => l.id === lineId) ?? null;
  const planes = r.lines.filter((l) => l.kind === 'plane');
  const arrows = r.lines.filter((l) => l.kind === 'arrow');
  const now = new Date();
  const workings = [mulankWorking(active.day), bhagyankWorking(active.day, active.month, active.year), personalYearWorking(active.day, active.month, now.getFullYear())];
  const gifts = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => (r.counts[d] ?? 0) > 0);
  return (
    <Screen edges={['top']}>
      <Eyebrow>Your chart</Eyebrow>
      <H1>{active.name}</H1>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Tile label="Mulank" value={r.mulank} />
        <Tile label="Bhagyank" value={r.bhagyank} />
        <Tile label="Life path" value={path} />
      </View>
      <LoShuGridView counts={r.counts} highlight={selected ? [...selected.digits] : []} />
      {selected ? (
        <Card>
          <Text style={{ fontFamily: F.sansSemi, color: C.gold, fontSize: 13, lineHeight: 18 }}>{selected.kind === 'plane' ? 'Plane' : 'Arrow'}</Text>
          <H2>{selected.name}</H2>
          <P muted={false}>{`${selected.digits.join(' · ')} · ${STATUS[selected.status]}`}</P>
          <P size={13}>{selected.missing.length ? `Quiet digits: ${selected.missing.join(', ')}` : 'All three digits are present.'}</P>
        </Card>
      ) : null}
      <Text style={{ fontFamily: F.sansSemi, color: C.muted, fontSize: 13, lineHeight: 18 }}>Planes</Text>
      <View style={{ gap: 8 }}>{planes.map((l) => <LineChip key={l.id} name={l.name} status={STATUS[l.status]} on={l.id === lineId} onPress={() => setLineId(l.id)} />)}</View>
      <Text style={{ fontFamily: F.sansSemi, color: C.muted, fontSize: 13, lineHeight: 18 }}>Arrows</Text>
      <View style={{ gap: 8 }}>{arrows.map((l) => <LineChip key={l.id} name={l.name} status={STATUS[l.status]} on={l.id === lineId} onPress={() => setLineId(l.id)} />)}</View>
      <Card gold>
        <Eyebrow>Gifts and lessons</Eyebrow>
        <H2>Your gifts</H2>
        <P size={13}>Digits present in your Lo Shu grid. A repeated digit is marked as strong. These are traditional trait tags, not a diagnosis.</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {gifts.map((d) => {
            const n = r.counts[d] ?? 0;
            return (
              <View key={d} style={{ minWidth: 108, flexGrow: 1, borderRadius: 16, borderWidth: 1, borderColor: n > 1 ? C.gold : C.goldLine, backgroundColor: n > 1 ? C.cardElevated : C.card, padding: 12, gap: 4 }}>
                <Text style={{ fontFamily: F.serif, color: C.gold, fontSize: 22, lineHeight: 28 }}>{n > 1 ? `${d} ×${n}` : d}</Text>
                <Text style={{ fontFamily: F.sansMed, color: C.text, fontSize: 13, lineHeight: 18 }}>{DIGIT_HAVE[d].area}</Text>
                {n > 1 ? <Text style={{ fontFamily: F.sansSemi, color: C.goldSoft, fontSize: 12, lineHeight: 16 }}>Strong</Text> : null}
              </View>
            );
          })}
        </View>
        <H2>Your lessons</H2>
        <P size={13}>{r.missing.length ? 'Missing digits, with a small practice you can try.' : 'Every digit from 1 to 9 is present.'}</P>
        {r.missing.map((d) => (
          <View key={d} style={{ gap: 2 }}>
            <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 15, lineHeight: 20 }}>{`${d} · ${DIGIT_MISSING[d].area}`}</Text>
            <P size={13}>{DIGIT_MISSING[d].practice}</P>
          </View>
        ))}
      </Card>
      <Eyebrow>Core numbers</Eyebrow>
      <H2>Step by step</H2>
      {workings.map((w) => (
        <Card key={w.label}>
          <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 12, lineHeight: 16 }}>{w.label}</Text>
          <Text style={{ fontFamily: F.serif, color: C.gold, fontSize: 36, lineHeight: 42 }}>{w.value}</Text>
          <Text style={{ fontFamily: F.sans, color: C.text, fontSize: 14, lineHeight: 20 }}>{w.chain}</Text>
        </Card>
      ))}
      <Card gold>
        <Eyebrow>Chaldean and Western</Eyebrow>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 12, lineHeight: 16 }}>Chaldean name</Text>
            <Text style={{ fontFamily: F.serif, color: C.gold, fontSize: 36, lineHeight: 42 }}>{ch.value}</Text>
            <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 12, lineHeight: 16 }}>{ch.compound ? `Compound ${ch.compound}` : 'Single digit'}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 12, lineHeight: 16 }}>Western expression</Text>
            <Text style={{ fontFamily: F.serif, color: C.gold, fontSize: 36, lineHeight: 42 }}>{west.expression}</Text>
            <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 12, lineHeight: 16 }}>{west.totals.expression > 9 ? `Compound ${west.totals.expression}` : 'Single digit'}</Text>
          </View>
        </View>
        <P muted={false}>{`Soul urge ${west.soulUrge} · Personality ${west.personality}`}</P>
        <P size={13}>Two traditional letter charts of the same name, beside your Lo Shu birth numbers. Spelling options stay in the Name Report.</P>
      </Card>
      <P size={13}>{`Missing digits: ${r.missing.join(', ') || 'none'}`}</P>
      <NativeAdCard entitled={s.ent.pro} historyCount={r.lines.length} />
      <NameReportBanner />
    </Screen>
  );
}

function LineChip({ name, status, on, onPress }: { name: string; status: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress}
      style={{ minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: on ? C.gold : C.goldLine, backgroundColor: on ? C.cardElevated : C.card, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <Text style={{ fontFamily: F.sansMed, color: C.text, fontSize: 15, lineHeight: 20, flex: 1 }}>{name}</Text>
      <Text style={{ fontFamily: F.sansSemi, color: on ? C.gold : C.muted, fontSize: 13, lineHeight: 18 }}>{status}</Text>
    </Pressable>
  );
}
