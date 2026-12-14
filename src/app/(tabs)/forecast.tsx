import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card, Eyebrow, H1, Screen, Table, P } from '../../components/ui';
import { canOpenFullReport } from '../../logic/entitlements';
import { useStore } from '../../store';
import { reading } from '../../engine/reading';
import { MONTHS, YEAR_THEME } from '../../content/en';
import { C, F } from '../../theme';
import { useRewardUnlock, grantRewardUnlock } from '../../ads/rewardUnlock';
import { rewardedOfferAvailable, showRewardedAd } from '../../ads/rewarded';
import { trackAdEvent } from '../../services/analytics';
import { proFeatureRoute } from '../../logic/paywall';

const r12 = (a: Parameters<typeof reading>[0]) => reading(a, new Date()).months;

export default function Forecast() {
  const router = useRouter();
  const { s, active } = useStore();
  const unlocked = useRewardUnlock('forecast');
  const [adMsg, setAdMsg] = useState('');
  if (!active) return null;
  const report = canOpenFullReport(s.paidProfiles, active.id);
  const open = s.ent.pro || report || unlocked;
  const forecastGate = proFeatureRoute('forecast', { pro: s.ent.pro, reportForProfile: report, profileCount: s.profiles.length });
  const shown = open ? r12(active) : r12(active).slice(0, 3);
  const year = reading(active, new Date());
  return (
    <Screen edges={['top']}>
      <Eyebrow>Forecast</Eyebrow>
      <H1>The year ahead</H1>
      <Card gold>
        <Text style={{ fontFamily: F.serif, color: C.text, fontSize: 22, lineHeight: 28 }}>{`Personal Year ${year.personalYear}`}</Text>
        <P muted={false}>{`${YEAR_THEME[year.personalYear].name}. ${YEAR_THEME[year.personalYear].focus}`}</P>
      </Card>
      <Card>
        <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 15, lineHeight: 20 }}>Next months</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 168, paddingTop: 8 }}>
          {shown.map((p) => (
            <View key={`${p.year}-${p.month}`} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, minWidth: 0 }}>
              <Text style={{ color: C.text, fontFamily: F.sansSemi, fontSize: 11, lineHeight: 14 }}>{p.number}</Text>
              <View style={{ width: '100%', height: Math.max(8, p.number * 12), backgroundColor: C.gold, borderTopLeftRadius: 6, borderTopRightRadius: 6 }} />
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: C.muted, fontFamily: F.sans, fontSize: 10, lineHeight: 13 }}>{MONTHS[p.month - 1]}</Text>
            </View>
          ))}
        </View>
      </Card>
      <Table head={['Month', 'No.', 'Theme']} widths={[1.2, 0.5, 1.6]} rows={shown.map((p) => [`${MONTHS[p.month - 1]} ${p.year}`, p.number, YEAR_THEME[p.number].name])} />
      {!open && forecastGate ? <Card gold><P muted={false}>The other nine months are part of Ank Pro.</P><Button title="See all 12 months" onPress={() => router.push(forecastGate as '/paywall')} />
        {rewardedOfferAvailable(s.ent.pro) ? <Button kind="ghost" title="Watch an ad: unlock all 12 months for 24 hours" onPress={async () => {
          trackAdEvent('ad_reward_offer_tap');
          const r = await showRewardedAd(s.ent.pro);
          if (r === 'earned') { await grantRewardUnlock('forecast'); setAdMsg(''); } else setAdMsg(r === 'unavailable' ? 'No ad is available right now. Try again later.' : 'Watch the whole ad to unlock.');
        }} /> : null}
        {adMsg ? <P size={13}>{adMsg}</P> : null}</Card> : null}
      <P size={13}>Month numbers follow your Personal Year. They are prompts for reflection, not predictions.</P>
    </Screen>
  );
}
