import { ANDROID_FREE_WITH_ADS } from '../androidFree';
import React from 'react';
import { useRouter } from 'expo-router';
import { Button, Card, H1, P, Screen } from '../components/ui';
import { useStore } from '../store';
import { t } from '../i18n';
import { useReportPrice } from '../components/ReportBlocks';
export default function Limit() {
  const router = useRouter(); const { s } = useStore(); const price = useReportPrice();
  return (
    <Screen><H1>{t(s.language, 'limit.title')}</H1><P>{t(s.language, 'limit.body')}</P>
      <Card gold><P muted={false}>Name Report · {price} once. Includes 5 free checks every day for life.</P></Card>
      <Card><P muted={false}>Pro · unlimited checks. Weekly, monthly, yearly or lifetime.</P></Card>
      <Button title={`Get the Name Report · ${price}`} onPress={() => router.replace('/name-report')} />
      {!ANDROID_FREE_WITH_ADS && <Button kind="ghost" title="See Pro plans" onPress={() => router.replace('/paywall?placement=usage')} />}
      <Button kind="ghost" title="Not now" onPress={() => router.back()} />
    </Screen>
  );
}
