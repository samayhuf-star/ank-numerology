import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { LAYOUT } from '../engine/loshu';
import { C, F } from '../theme';

export function LoShuGridView({ counts, size, highlight = [], showLegend, aura = false }: {
  counts: Record<number, number>;
  size?: number;
  highlight?: number[];
  showLegend?: boolean;
  /** Welcome hero: a gold and indigo glow around the grid. */
  aura?: boolean;
}) {
  const compact = size !== undefined && size < 56;
  const legend = showLegend ?? !compact;
  const present = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => (counts[d] ?? 0) > 0);
  const repeated = present.filter((d) => (counts[d] ?? 0) > 1);
  const missing = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !(counts[d] ?? 0));
  const highlighted = new Set(highlight);
  const body = (
    <View style={{ gap: compact ? 8 : 12 }} accessible accessibilityLabel={`Lo Shu grid. Present: ${present.join(', ') || 'none'}. Repeated: ${repeated.map((d) => `${d} times ${counts[d]}`).join(', ') || 'none'}. Missing: ${missing.join(', ') || 'none'}.`}>
      <LinearGradient colors={['rgba(243,201,120,0.85)', 'rgba(90,98,170,0.55)'] as const} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: compact ? 16 : 28, padding: 1 }}>
        <View style={{ backgroundColor: C.card, borderRadius: compact ? 15 : 27, padding: compact ? 8 : 14, gap: compact ? 6 : 10 }}>
          {LAYOUT.map((row, r) => (
            <View key={r} style={{ flexDirection: 'row', gap: compact ? 6 : 10 }}>
              {row.map((d) => {
                const n = counts[d] ?? 0;
                const on = n > 0;
                const hot = highlighted.has(d);
                return (
                  <View key={d} style={[s.glow, on && s.glowOn, hot && s.glowHot, size ? { height: size } : s.flexCell]}>
                    <View style={[s.cell, { borderColor: hot ? C.gold : on ? 'rgba(18,20,43,0.2)' : C.border }, size ? { height: size, borderRadius: size < 48 ? 8 : 14 } : null]}>
                      {on ? <LinearGradient colors={['#F3C978', '#E8B960'] as const} style={StyleSheet.absoluteFill} /> : null}
                      <Text style={{ fontFamily: F.serif, fontSize: size ? Math.max(13, Math.round(size * 0.42)) : 30, lineHeight: size ? Math.max(16, Math.round(size * 0.5)) : 36, color: on ? C.ink : '#5C6288' }}>{d}</Text>
                      {n > 1 ? <View style={[s.badge, compact && s.badgeCompact]}><Text style={[s.badgeText, compact && { fontSize: 8 }]}>×{n}</Text></View> : null}
                    </View>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </LinearGradient>
      {legend ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Legend swatch={C.gold} label="Present" />
          <Legend swatch={C.goldSoft} label="Repeated" mark="×" />
          <Legend swatch="#2A2E4E" label="Missing" />
          {highlight.length ? <Legend swatch={C.gold} label="Selected line" ring /> : null}
        </View>
      ) : null}
    </View>
  );
  if (!aura) return body;
  return (
    <View style={s.aura}>
      <View pointerEvents="none" style={s.auraGold} />
      <View pointerEvents="none" style={s.auraIndigo} />
      <LinearGradient pointerEvents="none" colors={['rgba(243,201,120,0.34)', 'rgba(14,16,36,0.05)', 'rgba(88,98,190,0.42)'] as const} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={s.auraWash} />
      {body}
    </View>
  );
}

function Legend({ swatch, label, mark, ring }: { swatch: string; label: string; mark?: string; ring?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: swatch, borderWidth: ring ? 1.5 : 0, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' }}>
        {mark ? <Text style={{ fontFamily: F.sansSemi, fontSize: 8, color: C.ink }}>{mark}</Text> : null}
      </View>
      <Text style={{ fontFamily: F.sans, fontSize: 12, lineHeight: 16, color: C.muted }}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  glow: { flex: 1, borderRadius: 16 },
  glowOn: { boxShadow: '0 0 16px rgba(232,185,96,0.45)' },
  glowHot: { boxShadow: '0 0 18px rgba(243,201,120,0.85)' },
  flexCell: { aspectRatio: 1, minHeight: 68 },
  cell: { flex: 1, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#141628' },
  badge: { position: 'absolute', top: 6, right: 6, minWidth: 22, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  badgeCompact: { top: 2, right: 2, minWidth: 16, height: 14 },
  badgeText: { fontFamily: F.sansSemi, fontSize: 10, color: C.goldSoft },
  aura: { borderRadius: 36, padding: 14, overflow: 'visible' },
  auraGold: { position: 'absolute', top: 0, left: 8, right: 8, bottom: 0, borderRadius: 36, backgroundColor: 'rgba(232,185,96,0.16)', boxShadow: '0 0 36px rgba(232,185,96,0.55)' },
  auraIndigo: { position: 'absolute', top: 18, left: 0, right: 0, bottom: 6, borderRadius: 40, backgroundColor: 'rgba(70,78,160,0.28)', boxShadow: '0 0 42px rgba(120,130,220,0.5)' },
  auraWash: { position: 'absolute', top: 4, left: 4, right: 4, bottom: 4, borderRadius: 32 },
});
