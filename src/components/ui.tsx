import React from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View, ViewStyle, TextInput, TextInputProps, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { C, F } from '../theme';

export { LoShuGridView } from './LoShuGrid';

type Edge = 'top' | 'bottom' | 'left' | 'right';
export function Screen({ children, scroll = true, pad = 20, edges = ['top', 'bottom'], footer }: {
  children: React.ReactNode; scroll?: boolean; pad?: number; edges?: Edge[]; footer?: React.ReactNode;
}) {
  const body = scroll ? (
    <ScrollView contentContainerStyle={{ flexGrow: 1, padding: pad, gap: 16, paddingBottom: footer ? 12 : pad + 12 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : <View style={{ flex: 1, padding: pad, gap: 16 }}>{children}</View>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={edges}>
      <LinearGradient pointerEvents="none" colors={['rgba(232,185,96,0.16)', 'rgba(14,16,36,0)'] as const} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 240 }} />
      {body}
      {footer ? <View style={{ paddingHorizontal: pad, paddingTop: 4, paddingBottom: 8, gap: 10 }}>{footer}</View> : null}
    </SafeAreaView>
  );
}
export function H1({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const size = width < 360 ? 28 : 34;
  return <Text accessibilityRole="header" style={[s.h1, { fontSize: size, lineHeight: Math.round(size * 1.28) }]}>{children}</Text>;
}
export const H2 = ({ children }: { children: React.ReactNode }) => <Text accessibilityRole="header" style={s.h2}>{children}</Text>;
export const Eyebrow = ({ children }: { children: React.ReactNode }) => <Text style={s.eyebrow}>{String(children).toUpperCase()}</Text>;
export const P = ({ children, muted = true, size = 15 }: { children: React.ReactNode; muted?: boolean; size?: number }) =>
  <Text style={{ fontFamily: F.sans, fontSize: size, lineHeight: Math.round(size * 1.5), color: muted ? C.muted : C.text }}>{children}</Text>;
export const Card = ({ children, style, gold }: { children: React.ReactNode; style?: ViewStyle; gold?: boolean }) =>
  <View style={[s.card, gold && s.cardGold, style]}>{children}</View>;
/** Frosted indigo surface with a gold hairline. `alert` marks a failed validation. */
export function Glass({ children, alert = false, style }: { children: React.ReactNode; alert?: boolean; style?: ViewStyle }) {
  return <View style={[s.glass, alert && { borderColor: C.warn }, style]}>{children}</View>;
}
export function Button({ title, onPress, kind = 'primary', disabled }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost'; disabled?: boolean }) {
  const primary = kind === 'primary';
  const label = <Text style={{ fontFamily: primary ? F.sansSemi : F.sansMed, fontSize: primary ? 17 : 15, lineHeight: primary ? 22 : 20, color: primary ? C.ink : C.goldSoft, textAlign: 'center' }}>{title}</Text>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.btn, !primary && s.ghost, disabled && { opacity: 0.4 }, pressed && !disabled && { opacity: 0.86 }]}>
      {primary ? <LinearGradient colors={['#F3C978', '#E8B960'] as const} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.btnFill}>{label}</LinearGradient> : label}
    </Pressable>
  );
}
export function Tile({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <Card style={{ flex: 1, padding: 14, minWidth: 0 }}>
      <Text style={{ fontFamily: F.sans, fontSize: 12, lineHeight: 16, color: C.muted }}>{label}</Text>
      <Text style={{ fontFamily: F.serif, fontSize: 32, lineHeight: 40, color: C.gold }}>{value}</Text>
      {sub ? <Text style={{ fontFamily: F.sans, fontSize: 12, lineHeight: 16, color: C.muted }}>{sub}</Text> : null}
    </Card>
  );
}
export function Field({ label, ...rest }: { label: string } & TextInputProps) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: F.sansSemi, fontSize: 13, lineHeight: 18, color: C.muted }}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#6E7498" {...rest}
        style={{ minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: C.goldLine, backgroundColor: C.cardElevated, color: C.text, fontSize: 17, paddingHorizontal: 16, paddingVertical: 14, fontFamily: F.sans }} />
    </View>
  );
}
/** Tap-to-choose list in a bottom sheet. Nothing to type, so nothing can be mistyped. Shows `error` under the box. */
export function Picker({ label, value, options, onChange, display, error, placeholder = 'Select' }: { label: string; value: string; options: string[]; onChange: (v: string) => void; display?: (v: string) => string; error?: string; placeholder?: string }) {
  const [open, setOpen] = React.useState(false);
  const show = (v: string) => (display ? display(v) : v);
  return (
    <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
      <Text style={{ fontFamily: F.sansSemi, fontSize: 13, lineHeight: 18, color: C.muted }}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)}
        style={{ minHeight: 52, borderRadius: 16, borderWidth: error ? 1.5 : 1, borderColor: error ? C.warn : C.goldLine, backgroundColor: C.cardElevated, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ fontFamily: F.sans, fontSize: 17, lineHeight: 22, color: value ? C.text : C.muted, flex: 1 }}>{value ? show(value) : placeholder}</Text>
        <Text style={{ color: C.goldSoft, fontSize: 16 }}>▾</Text>
      </Pressable>
      {error ? <Text accessibilityRole="alert" style={{ color: C.warn, fontSize: 12, lineHeight: 16, fontFamily: F.sans }}>{error}</Text> : null}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,7,18,0.72)' }]} onPress={() => setOpen(false)} />
          <View style={{ maxHeight: '70%', backgroundColor: C.cardElevated, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 28, borderWidth: 1, borderColor: C.goldLine }}>
            <Text style={{ fontFamily: F.serif, fontSize: 22, lineHeight: 28, color: C.text, marginBottom: 8 }}>{label}</Text>
            <FlatList data={options} keyExtractor={(x) => x} initialNumToRender={24}
              initialScrollIndex={Math.max(0, options.indexOf(value))} getItemLayout={(_, i) => ({ length: 48, offset: 48 * i, index: i })}
              renderItem={({ item }) => (
                <Pressable accessibilityRole="button" onPress={() => { onChange(item); setOpen(false); }} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8, backgroundColor: item === value ? C.bg : 'transparent', borderRadius: 12 }}>
                  <Text style={{ fontFamily: F.sans, fontSize: 17, lineHeight: 22, color: item === value ? C.gold : C.text }}>{show(item)}</Text>
                </Pressable>
              )} />
          </View>
        </View>
      </Modal>
    </View>
  );
}
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress}
      style={{ minHeight: 44, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, borderWidth: 1, borderColor: on ? C.gold : C.border, backgroundColor: on ? C.gold : C.card, justifyContent: 'center', maxWidth: '100%' }}>
      <Text style={{ fontFamily: F.sansMed, fontSize: 15, lineHeight: 20, color: on ? C.ink : C.text }}>{label}</Text>
    </Pressable>
  );
}
/** Equal-size option grid: fixed columns, same width and height, centered text. */
export function OptionGrid({ options, value, onChange, columns = 2, height = 60 }: {
  options: { id: string; label: string }[]; value: string; onChange: (id: string) => void; columns?: number; height?: number;
}) {
  const rows: ({ id: string; label: string } | null)[][] = [];
  for (let i = 0; i < options.length; i += columns) {
    const row: ({ id: string; label: string } | null)[] = options.slice(i, i + columns);
    rows.push(row);
  }
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
      {rows.map((row, ri) => (
        <View key={ri} style={{ flexDirection: 'row', gap: 12 }}>
          {row.map((o, ci) => o ? (
            <Pressable key={o.id} accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ selected: value === o.id, checked: value === o.id }} onPress={() => onChange(o.id)}
              style={{ flex: 1, flexBasis: 0, minWidth: 0, height, borderRadius: 16, borderWidth: value === o.id ? 1.5 : 1, borderColor: value === o.id ? C.gold : C.border, backgroundColor: value === o.id ? C.gold : C.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 }}>
              <Text numberOfLines={2} style={{ fontFamily: F.sansMed, fontSize: 15, lineHeight: 20, textAlign: 'center', color: value === o.id ? C.ink : C.text }}>{o.label}</Text>
            </Pressable>
          ) : <View key={`pad${ci}`} style={{ flex: 1, flexBasis: 0, minWidth: 0 }} />)}
        </View>
      ))}
    </View>
  );
}
export function Table({ head, rows, widths }: { head: string[]; rows: (string | number)[][]; widths?: number[] }) {
  const w = (i: number) => ({ flex: widths?.[i] ?? 1, minWidth: 0 });
  return (
    <View style={{ borderWidth: 1, borderColor: C.goldLine, borderRadius: 16, overflow: 'hidden', backgroundColor: C.card }}>
      <View style={{ flexDirection: 'row', backgroundColor: C.soft, padding: 10, gap: 8 }}>{head.map((h, i) => <Text key={i} style={[s.th, w(i)]}>{h}</Text>)}</View>
      {rows.map((r, ri) => (
        <View key={ri} style={{ flexDirection: 'row', padding: 10, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border }}>
          {r.map((c, i) => <Text key={i} style={[s.td, w(i)]}>{String(c)}</Text>)}
        </View>
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  h1: { fontFamily: F.serif, color: C.text },
  h2: { fontFamily: F.serifMed, fontSize: 22, lineHeight: 28, color: C.text },
  eyebrow: { fontFamily: F.sansSemi, fontSize: 12, lineHeight: 16, color: C.gold, letterSpacing: 1.4 },
  card: { backgroundColor: C.card, borderColor: C.goldLine, borderWidth: 1, borderRadius: 22, padding: 16, gap: 8 },
  cardGold: { backgroundColor: C.cardElevated, borderColor: C.gold, borderWidth: 1.5 },
  glass: { backgroundColor: 'rgba(26, 29, 58, 0.62)', borderWidth: 1, borderColor: 'rgba(232, 185, 96, 0.42)', borderRadius: 22, padding: 16, gap: 12 },
  btn: { width: '100%', borderRadius: 16, overflow: 'hidden' },
  btnFill: { minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  ghost: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: C.goldLine, backgroundColor: 'transparent' },
  th: { fontFamily: F.sansSemi, fontSize: 12, lineHeight: 16, color: C.text },
  td: { fontFamily: F.sans, fontSize: 13, lineHeight: 18, color: C.muted },
});
