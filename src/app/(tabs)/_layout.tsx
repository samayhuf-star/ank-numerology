import React, { useCallback, useEffect, useRef } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { TabIcon } from '../../components/TabIcon';
import { useStore } from '../../store';
import { recordKeyActionAndMaybePaywall } from '../../services/paywallEngagement';
import { maybeShowInterstitial } from '../../ads/interstitial';
import { t } from '../../i18n';
import { C } from '../../theme';

export default function TabsLayout() {
  const { s, set } = useStore();
  const router = useRouter();
  const latest = useRef(s);
  useEffect(() => { latest.current = s; }, [s]);
  const onTabFocus = useCallback(() => {
    void recordKeyActionAndMaybePaywall(latest.current, set, router).then((paywall) => { if (!paywall && !latest.current.ent.pro) void maybeShowInterstitial(false); });
  }, [set, router]);
  const L = (k: Parameters<typeof t>[1]) => t(s.language, k);
  const opt = (title: string, name: 'today' | 'chart' | 'names' | 'forecast') => ({
    title, tabBarIcon: ({ color }: { color: unknown }) => <TabIcon name={name} color={String(color)} />,
  });
  return (
    <Tabs
      screenListeners={{ focus: onTabFocus }}
      screenOptions={{ headerShown: false, tabBarActiveTintColor: C.gold, tabBarInactiveTintColor: C.muted,
      tabBarStyle: { backgroundColor: C.bgDeep, borderTopColor: C.goldLine, borderTopWidth: 1 },
      tabBarLabelStyle: { fontSize: 11, lineHeight: 14 } }}>
      <Tabs.Screen name="today" options={opt(L('tabs.today'), 'today')} />
      <Tabs.Screen name="chart" options={opt(L('tabs.chart'), 'chart')} />
      <Tabs.Screen name="names" options={opt(L('tabs.names'), 'names')} />
      <Tabs.Screen name="forecast" options={opt(L('tabs.forecast'), 'forecast')} />
    </Tabs>
  );
}
