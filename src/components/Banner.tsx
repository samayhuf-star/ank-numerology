import { ANDROID_FREE_WITH_ADS } from '../androidFree';
import React from 'react';
import { Pressable, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../store';
import { C, F } from '../theme';
import { useReportPrice } from './ReportBlocks';
export function NameReportBanner() {
  const router = useRouter(); const { s, active } = useStore(); const price = useReportPrice();
  if (ANDROID_FREE_WITH_ADS || !active || s.paidProfiles.includes(active.id)) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push('/name-report')}
      style={{ backgroundColor: C.cardElevated, borderColor: C.gold, borderWidth: 1, borderRadius: 22, padding: 16, gap: 4 }}>
      <Text style={{ fontFamily: F.sansSemi, color: C.gold, fontSize: 15, lineHeight: 20 }}>Name Report · {price}</Text>
      <Text style={{ fontFamily: F.sans, color: C.muted, fontSize: 13, lineHeight: 19 }}>Check your name and see what to change. Includes 5 free checks every day for life.</Text>
    </Pressable>
  );
}
