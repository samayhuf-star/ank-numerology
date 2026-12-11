import React, { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Localization from 'expo-localization';
import { BirthFields } from '../components/BirthFields';
import { Button, Card, Chip, Field, Glass, H1, LoShuGridView, P, Screen } from '../components/ui';
import { useStore } from '../store';
import { t, coverage, fromLocale } from '../i18n';
import { LANGUAGES } from '../i18n/languages';
import { bhagyank, chaldeanName, isValidDate, lifePath, loShuGrid, mulank, pythagoreanName } from '../engine/numerology';
import { recordCheck } from '../logic/entitlements';
import { daysIndex } from '../engine/cycles';
import { requestPermission } from '../services/notifications';
import { setPushConsent } from '../services/push';
import { logOnboardingComplete } from '../services/analytics';
import { C, F } from '../theme';

/** Number of onboarding screens (read by the autopilot panel). */
export const ONBOARDING_SCREENS = 3;

const DEMO = { 1: 1, 2: 1, 3: 1, 7: 1, 9: 2 } as Record<number, number>;
const GOALS = ['career', 'love', 'money', 'name', 'curious'] as const;

export default function Onboarding() {
  const router = useRouter();
  const { s, set } = useStore();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [d, setD] = useState(''); const [m, setM] = useState(''); const [y, setY] = useState('');
  const [lang, setLang] = useState(() => fromLocale(Localization.getLocales()[0]?.languageTag));
  const [goal, setGoal] = useState('');
  const [reminders, setReminders] = useState(true);
  const [tried, setTried] = useState(false);
  const L = (k: Parameters<typeof t>[1]) => t(lang, k);

  const day = parseInt(d, 10), month = parseInt(m, 10), year = parseInt(y, 10);
  const dateOk = isValidDate(day, month, year) && year >= 1900 && year <= new Date().getFullYear();
  const nameOk = name.replace(/[^A-Za-z]/g, '').length >= 2;
  const dim = (month >= 1 && month <= 12 && year >= 1900) ? new Date(Date.UTC(year, month, 0)).getUTCDate() : 31;
  const dobErr = (tried && !dateOk) ? {
    day: !d ? L('dob.pickDay') : (day > dim ? L('dob.error') : undefined),
    month: !m ? L('dob.pickMonth') : undefined,
    year: !y ? L('dob.pickYear') : (dateOk ? undefined : L('dob.error')),
  } : {};

  async function finish() {
    if (reminders) await requestPermission().catch(() => false);
    setPushConsent(false);
    const today = daysIndex(new Date());
    const id = `p${Date.now()}`;
    const usage = recordCheck(s.ent, s.usage, today);
    const alreadyPro = s.ent.pro;
    set({
      onboarded: true, language: lang, focus: [], onb: goal ? { goal } : {},
      profiles: [{ id, name: name.trim(), day, month, year }], activeId: id, usage,
      notif: { daily: reminders, practice: reminders, weekly: reminders, yearNote: reminders, tips: 'no', time: '08:00' },
      startDay: today, lastOpenDay: today,
    });
    void logOnboardingComplete();
    if (alreadyPro) router.replace('/result');
    else router.replace('/paywall?placement=post_onboarding');
  }

  const dots = (
    <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
      {Array.from({ length: ONBOARDING_SCREENS }).map((_, i) => <View key={i} style={{ width: i === step ? 22 : 6, height: 6, borderRadius: 3, backgroundColor: i === step ? C.gold : C.border }} />)}
    </View>
  );

  if (step === 0) return (
    <Screen footer={<><View>{dots}</View><Button title={L('next')} onPress={() => setStep(1)} /><Button kind="ghost" title={L('skip')} onPress={() => setStep(1)} /></>}>
      <Text style={{ fontFamily: F.serif, fontSize: 13, lineHeight: 18, color: C.gold, letterSpacing: 1.2 }}>ANK</Text>
      <H1>{L('welcome.title')}</H1>
      <P>{L('welcome.body')}</P>
      <LoShuGridView counts={DEMO} aura />
      <Card>
        <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16, lineHeight: 22 }}>{L('lang.title')}</Text>
        <P size={13}>{L('lang.body')}</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{LANGUAGES.map((l) => <Chip key={l.code} label={l.native} on={lang === l.code} onPress={() => setLang(l.code)} />)}</View>
        {coverage(lang) < 1 ? <Text style={{ color: C.muted, fontSize: 12, lineHeight: 17, fontFamily: F.sans }}>App screens for this language are still being translated and show in English for now. You can still order your Name Report in it where available.</Text> : null}
        <P size={12}>{L('lang.note')}</P>
      </Card>
    </Screen>
  );

  if (step === 1) return (
    <Screen footer={<><View>{dots}</View><Button title={L('continue')} onPress={() => { if (nameOk && dateOk) { setTried(false); setStep(2); } else setTried(true); }} /><Button kind="ghost" title="Back" onPress={() => setStep(0)} /></>}>
      <H1>{L('name.title')}</H1>
      <P>{L('name.body')}</P>
      <Glass alert={tried && !nameOk}>
        <Field label={L('name.field')} value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" textContentType="name" returnKeyType="next" />
        {tried && !nameOk ? <Text accessibilityRole="alert" style={{ color: C.warn, fontFamily: F.sans }}>{L('name.hint')}</Text> : <P size={12}>{L('name.hint')}</P>}
      </Glass>
      <H1>{L('dob.title')}</H1>
      <P>{L('dob.body')}</P>
      <BirthFields glass d={d} m={m} y={y} setD={setD} setM={setM} setY={setY} lang={lang} errors={dobErr} labels={{ day: L('dob.day'), month: L('dob.month'), year: L('dob.year') }} />
      {tried && !dateOk ? <Text accessibilityRole="alert" style={{ color: C.warn, fontFamily: F.sansSemi }}>{L('dob.fix')}</Text> : null}
      <Glass>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16, lineHeight: 22 }}>{L('alerts.group')}</Text>
            <P size={13}>{L('alerts.groupBody')}</P>
          </View>
          <Switch accessibilityLabel={L('alerts.group')} value={reminders} onValueChange={setReminders} trackColor={{ true: C.gold, false: C.soft }} />
        </View>
      </Glass>
    </Screen>
  );

  const grid = loShuGrid(day, month, year);
  const ch = chaldeanName(name);
  const west = pythagoreanName(name);
  return (
    <Screen footer={<><View>{dots}</View><Button title={L('begin')} onPress={finish} /><Button kind="ghost" title="Back" onPress={() => setStep(1)} /></>}>
      <H1>{L('systems.title')}</H1>
      <P>{L('systems.body')}</P>
      <LoShuGridView counts={grid} aura />
      <Card gold>
        <Text style={{ fontFamily: F.sansSemi, color: C.gold, fontSize: 12, lineHeight: 16, letterSpacing: 1.2 }}>01 · LO SHU</Text>
        <Text style={{ fontFamily: F.serif, color: C.text, fontSize: 26, lineHeight: 32 }}>{L('systems.loshu')}</Text>
        <P muted={false}>{L('systems.loshuBody')}</P>
        <P muted={false}>{t(lang, 'preview.body', { birth: mulank(day), destiny: bhagyank(day, month, year) })}</P>
      </Card>
      <Card>
        <Text style={{ fontFamily: F.sansSemi, color: C.gold, fontSize: 12, lineHeight: 16, letterSpacing: 1.2 }}>02 · CHALDEAN</Text>
        <Text style={{ fontFamily: F.serif, color: C.text, fontSize: 26, lineHeight: 32 }}>{L('systems.chaldean')}</Text>
        <P muted={false}>{L('systems.chaldeanBody')}</P>
        <Text style={{ fontFamily: F.serif, fontSize: 40, lineHeight: 48, color: C.gold }}>{ch.value}</Text>
      </Card>
      <Card>
        <Text style={{ fontFamily: F.sansSemi, color: C.gold, fontSize: 12, lineHeight: 16, letterSpacing: 1.2 }}>03 · WESTERN</Text>
        <Text style={{ fontFamily: F.serif, color: C.text, fontSize: 26, lineHeight: 32 }}>{L('systems.western')}</Text>
        <P muted={false}>{L('systems.westernBody')}</P>
        <Text style={{ fontFamily: F.serif, fontSize: 40, lineHeight: 48, color: C.gold }}>{west.expression}</Text>
        <P muted={false}>{`Soul urge ${west.soulUrge} · Life path ${lifePath(day, month, year)}`}</P>
      </Card>
      <Card>
        <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16, lineHeight: 22 }}>{L('q.goal.title')}</Text>
        <P size={13}>{L('q.goal.body')}</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {GOALS.map((id) => <Chip key={id} label={L(`q.goal.${id}`)} on={goal === id} onPress={() => setGoal(goal === id ? '' : id)} />)}
        </View>
      </Card>
      <P size={12}>{L('disclaimer')}</P>
    </Screen>
  );
}
