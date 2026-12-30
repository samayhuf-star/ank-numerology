import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card, Eyebrow, H1, LoShuGridView, P, Screen, Tile } from '../../components/ui';
import { NameReportBanner } from '../../components/Banner';
import { useStore } from '../../store';
import { reading } from '../../engine/reading';
import { DAY_GOOD, LUCKY, YEAR_THEME } from '../../content/en';
import { DAY_START } from '../../content/deep';
import { monthDays } from '../../engine/chart';
import { AdBanner } from '../../ads/AdBanner';
import { t } from '../../i18n';
import { C, F } from '../../theme';
import { proFeatureRoute } from '../../logic/paywall';

export default function Today() {
  const router = useRouter(); const { s, set, active } = useStore();
  if (!active) return null;
  const now = new Date(); const r = reading(active, now); const dg = DAY_GOOD[r.today.day];
  const theme = YEAR_THEME[r.personalYear];
  const daysGate = proFeatureRoute('best-days', { pro: s.ent.pro, reportForProfile: s.paidProfiles.includes(active.id), profileCount: s.profiles.length });
  const best = monthDays(active, now.getFullYear(), now.getMonth() + 1).cells.filter((c) => DAY_START.includes(c.pd));
  return (
    <Screen edges={['top']}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <Eyebrow>{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</Eyebrow>
        <Pressable accessibilityRole="button" onPress={() => router.push('/profiles')}><Text style={{ fontFamily: F.sansMed, color: C.goldSoft, fontSize: 14, lineHeight: 18 }}>Profiles</Text></Pressable>
      </View>
      <Card gold>
        <H1>{`Your Day Today · ${r.today.day}`}</H1>
        <P muted={false}>{`${active.name.split(' ')[0]}, this is a Personal Day ${r.today.day}. A prompt for how you spend the day, not a prediction.`}</P>
      </Card>
      {s.profiles.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {s.profiles.map((p) => {
            const on = p.id === active.id;
            return (
              <Pressable key={p.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => set({ activeId: p.id })}
                style={{ minHeight: 40, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: on ? C.gold : C.border, backgroundColor: on ? C.gold : C.card }}>
                <Text style={{ fontFamily: F.sansMed, color: on ? C.ink : C.text, fontSize: 14, lineHeight: 18 }}>{p.name.split(' ')[0]}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Tile label="Day" value={r.today.day} /><Tile label="Month" value={r.today.month} /><Tile label="Year" value={r.today.year} />
      </View>
      <LoShuGridView counts={r.counts} />
      <Card>
        <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16, lineHeight: 22 }}>Good for</Text>
        <P>{dg.good}</P>
        <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16, lineHeight: 22 }}>Go easy on</Text>
        <P>{dg.easy}</P>
        <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16, lineHeight: 22 }}>Lucky colour</Text>
        <P>{LUCKY[r.today.day].colours}</P>
      </Card>
      <Card gold>
        <Text style={{ fontFamily: F.serif, color: C.text, fontSize: 22, lineHeight: 28 }}>{`This year · ${theme.name}`}</Text>
        <P muted={false}>{theme.focus}</P>
      </Card>
      {daysGate ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Best days" onPress={() => router.push(daysGate as '/paywall')}>
          <Card>
            <Text style={{ fontFamily: F.serif, color: C.text, fontSize: 22, lineHeight: 28 }}>Best days</Text>
            <P>The days this month that suit a start are part of Ank Pro.</P>
          </Card>
        </Pressable>
      ) : (
        <Card>
          <Text style={{ fontFamily: F.serif, color: C.text, fontSize: 22, lineHeight: 28 }}>Best days</Text>
          <P muted={false}>{best.length ? best.map((c) => `${c.date}`).join(' · ') : 'No start-days fall in this month.'}</P>
          <P size={12}>Personal days 1, 3, 5 and 8. A prompt for timing, not a prediction.</P>
        </Card>
      )}
      <AdBanner entitled={s.ent.pro} />
      <NameReportBanner />
      <Button kind="ghost" title="See my free reading" onPress={() => router.push('/result')} />
      <Button kind="ghost" title="Open my Future Report" onPress={() => router.push('/future-report')} />
      <Button kind="ghost" title="Settings" onPress={() => router.push('/settings')} />
      <P size={12}>{t(s.language, 'disclaimer')}</P>
    </Screen>
  );
}
