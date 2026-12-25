import { ANDROID_FREE_WITH_ADS } from '../androidFree';
import React, { useReducer, useRef, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Localization from 'expo-localization';
import { BirthFields } from '../components/BirthFields';
import { Button, Card, Field, Glass, H1, LoShuGridView, OptionGrid, P, Screen } from '../components/ui';
import { useStore } from '../store';
import { t, coverage, fromLocale } from '../i18n';
import { LANGUAGES } from '../i18n/languages';
import { bhagyank, chaldeanName, loShuGrid, mulank, pythagoreanName, lifePath } from '../engine/numerology';
import { recordCheck } from '../logic/entitlements';
import { daysIndex } from '../engine/cycles';
import { requestPermission } from '../services/notifications';
import { setPushConsent } from '../services/push';
import { logOnboardingComplete } from '../services/analytics';
import {
  GOALS, ONBOARDING_SCREENS, STEP, canGoBack, canSkip, draftReducer, finishResult, initialDraft, isDateOk, isNameOk, nextStep,
  parseDate, prevStep, stepValid,
} from '../logic/onboardingFlow';
import { C, F } from '../theme';

/** Number of onboarding screens (read by the autopilot panel). */
export { ONBOARDING_SCREENS };

const DEMO = { 1: 1, 2: 1, 3: 1, 7: 1, 9: 2 } as Record<number, number>;

/**
 * One screen, one in-component step. The draft and step live here, so moving between steps never remounts or
 * loses the answers (the old router.replace('/onboarding?step=N') created a fresh route each time).
 */
export default function Onboarding() {
  const router = useRouter();
  const { s, set } = useStore();
  const [step, setStep] = useState(0);
  const [draft, dispatch] = useReducer(draftReducer, undefined, () => initialDraft(fromLocale(Localization.getLocales()[0]?.languageTag)));
  const [tried, setTried] = useState(false);
  const finishing = useRef(false);
  const { name, d, m, y, lang, goal, reminders } = draft;
  const L = (k: Parameters<typeof t>[1]) => t(lang, k);

  function goStep(n: number) { setTried(false); setStep(n); }

  const { day, month, year } = parseDate(draft);
  const nameOk = isNameOk(name);
  const dateOk = isDateOk(draft);
  const dim = (month >= 1 && month <= 12 && year >= 1900) ? new Date(Date.UTC(year, month, 0)).getUTCDate() : 31;
  const dobErr = (tried && !dateOk) ? {
    day: !d ? L('dob.pickDay') : (day > dim ? L('dob.error') : undefined),
    month: !m ? L('dob.pickMonth') : undefined,
    year: !y ? L('dob.pickYear') : (dateOk ? undefined : L('dob.error')),
  } : {};

  /** Primary button on steps 0..7: advance if valid, otherwise show what is wrong. */
  function onNext() {
    if (stepValid(step, draft)) goStep(nextStep(step));
    else setTried(true);
  }

  async function completeOnboarding() {
    if (finishing.current) return;
    const r = finishResult(draft);
    if (!r.ok) { setTried(true); setStep(r.step); return; }
    finishing.current = true;
    try {
      if (reminders) await requestPermission().catch(() => false);
      setPushConsent(false);
      const today = daysIndex(new Date());
      const id = `p${Date.now()}`;
      const usage = recordCheck(s.ent, s.usage, today);
      const alreadyPro = s.ent.pro;
      await set({
        onboarded: true, language: lang, focus: [], onb: goal ? { goal } : {},
        profiles: [{ id, name: name.trim(), day, month, year }], activeId: id, usage,
        notif: { daily: reminders, practice: reminders, weekly: reminders, yearNote: reminders, tips: 'no', time: '08:00' },
        startDay: today, lastOpenDay: today, lastPaywallDay: today,
      });
      void logOnboardingComplete();
      // replace, not push: onboarding must not stay under the paywall in the back stack.
      if (alreadyPro || ANDROID_FREE_WITH_ADS) router.replace('/(tabs)/today');
      else router.replace('/paywall?placement=post_onboarding&nextStep=done');
    } finally {
      finishing.current = false;
    }
  }

  const isReady = step === STEP.ready;
  const primaryTitle = isReady ? L('begin') : (step === STEP.name || step === STEP.birth || step === STEP.goal) ? L('continue') : L('next');

  const dots = (
    <View accessibilityLabel={`Step ${step + 1} of ${ONBOARDING_SCREENS}`} style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center' }}>
      {Array.from({ length: ONBOARDING_SCREENS }).map((_, i) => (
        <View key={i} style={{ width: i === step ? 22 : 6, height: 6, borderRadius: 3, backgroundColor: i === step ? C.gold : C.border }} />
      ))}
    </View>
  );

  // dots -16- primary -8- Back/Skip row -12- disclaimer (ready screen only). Bottom safe area comes from Screen.
  const footer = (
    <View style={{ paddingTop: 12, paddingBottom: 12, borderTopWidth: 1, borderTopColor: C.border }}>
      <View style={{ marginBottom: 16 }}>{dots}</View>
      <Button
        title={primaryTitle}
        disabled={step === STEP.goal && !goal}
        onPress={isReady ? () => { void completeOnboarding(); } : onNext}
      />
      {canGoBack(step) || canSkip(step) ? (
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
          {canGoBack(step) ? <View style={{ flex: 1 }}><Button kind="ghost" title="Back" onPress={() => goStep(prevStep(step))} /></View> : null}
          {canSkip(step) ? <View style={{ flex: 1 }}><Button kind="ghost" title={L('skip')} onPress={() => goStep(nextStep(step))} /></View> : null}
        </View>
      ) : null}
      {isReady ? (
        <Text style={{ marginTop: 12, fontFamily: F.sans, fontSize: 12, lineHeight: 17, color: C.muted, textAlign: 'center' }}>{L('disclaimer')}</Text>
      ) : null}
    </View>
  );

  const grid = loShuGrid(day, month, year);
  const ch = chaldeanName(name);
  const west = pythagoreanName(name);

  let body: React.ReactNode;
  switch (step) {
    case STEP.welcome:
      body = (
        <>
          <Text style={{ fontFamily: F.serif, fontSize: 13, lineHeight: 18, color: C.gold, letterSpacing: 1.2 }}>ANK</Text>
          <H1>{L('welcome.title')}</H1>
          <P>{L('welcome.body')}</P>
          <LoShuGridView counts={DEMO} aura />
        </>
      );
      break;
    case STEP.language:
      body = (
        <>
          <H1>{L('lang.title')}</H1>
          <P>{L('lang.body')}</P>
          <OptionGrid options={LANGUAGES.map((l) => ({ id: l.code, label: l.native }))} value={lang} onChange={(v) => dispatch({ type: 'lang', value: v })} height={52} />
          {coverage(lang) < 1 ? <Text style={{ color: C.muted, fontSize: 12, lineHeight: 17, fontFamily: F.sans }}>Some screens may show in English while translations are still rolling out.</Text> : null}
          <P size={12}>{L('lang.note')}</P>
        </>
      );
      break;
    case STEP.name:
      body = (
        <>
          <H1>{L('name.title')}</H1>
          <P>{L('name.body')}</P>
          <Glass alert={tried && !nameOk}>
            <Field label={L('name.field')} value={name} onChangeText={(v) => dispatch({ type: 'name', value: v })} autoCapitalize="words" autoComplete="name" textContentType="name" returnKeyType="next" onSubmitEditing={onNext} />
            {tried && !nameOk ? <Text accessibilityRole="alert" style={{ color: C.warn, fontFamily: F.sans }}>{L('name.hint')}</Text> : <P size={12}>{L('name.hint')}</P>}
          </Glass>
        </>
      );
      break;
    case STEP.birth:
      body = (
        <>
          <H1>{L('dob.title')}</H1>
          <P>{L('dob.body')}</P>
          <BirthFields glass d={d} m={m} y={y} setD={(v) => dispatch({ type: 'date', d: v })} setM={(v) => dispatch({ type: 'date', m: v })} setY={(v) => dispatch({ type: 'date', y: v })} lang={lang} errors={dobErr} labels={{ day: L('dob.day'), month: L('dob.month'), year: L('dob.year') }} />
          {tried && !dateOk ? <Text accessibilityRole="alert" style={{ color: C.warn, fontFamily: F.sansSemi }}>{L('dob.fix')}</Text> : null}
        </>
      );
      break;
    case STEP.goal:
      body = (
        <>
          <H1>{L('q.goal.title')}</H1>
          <P>{L('q.goal.body')}</P>
          <OptionGrid options={GOALS.map((id) => ({ id, label: L(`q.goal.${id}`) }))} value={goal} onChange={(v) => dispatch({ type: 'goal', value: v })} height={72} />
        </>
      );
      break;
    case STEP.reminders:
      body = (
        <>
          <H1>{L('alerts.group')}</H1>
          <P>{L('alerts.groupBody')}</P>
          <Glass>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16, lineHeight: 22 }}>Daily practice reminders</Text>
                <P size={13}>Optional nudges for your chart and missing-number practice.</P>
              </View>
              <Switch accessibilityLabel={L('alerts.group')} value={reminders} onValueChange={(v) => dispatch({ type: 'reminders', value: v })} trackColor={{ true: C.gold, false: C.soft }} />
            </View>
          </Glass>
        </>
      );
      break;
    case STEP.loShu:
      body = (
        <>
          <H1>{L('systems.title')}</H1>
          <P>{L('systems.body')}</P>
          <LoShuGridView counts={grid} aura />
          <Card gold>
            <Text style={{ fontFamily: F.sansSemi, color: C.gold, fontSize: 12, lineHeight: 16, letterSpacing: 1.2 }}>LO SHU</Text>
            <P muted={false}>{L('systems.loshuBody')}</P>
            <P muted={false}>{t(lang, 'preview.body', { birth: mulank(day), destiny: bhagyank(day, month, year) })}</P>
          </Card>
        </>
      );
      break;
    case STEP.nameNumbers:
      body = (
        <>
          <H1>{`${L('systems.chaldean')} + ${L('systems.western')}`}</H1>
          <Card>
            <Text style={{ fontFamily: F.sansSemi, color: C.gold, fontSize: 12, lineHeight: 16, letterSpacing: 1.2 }}>{L('systems.chaldean').toUpperCase()}</Text>
            <Text style={{ fontFamily: F.serif, fontSize: 40, lineHeight: 48, color: C.gold }}>{ch.value}</Text>
            <P size={13}>{L('systems.chaldeanBody')}</P>
          </Card>
          <Card>
            <Text style={{ fontFamily: F.sansSemi, color: C.gold, fontSize: 12, lineHeight: 16, letterSpacing: 1.2 }}>{L('systems.western').toUpperCase()}</Text>
            <Text style={{ fontFamily: F.serif, fontSize: 40, lineHeight: 48, color: C.gold }}>{west.expression}</Text>
            <P muted={false}>{`Soul urge ${west.soulUrge} · Life path ${lifePath(day, month, year)}`}</P>
          </Card>
        </>
      );
      break;
    default:
      body = (
        <>
          <H1>{name.trim() ? `You're all set, ${name.trim().split(/\s+/)[0]}.` : "You're all set."}</H1>
          <P>{"Your chart is ready. Let's take a look."}</P>
          <Card gold>
            <Text style={{ fontFamily: F.sansSemi, color: C.text, fontSize: 16, lineHeight: 22 }}>{name.trim()}</Text>
            <P muted={false}>{`Born ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`}</P>
            {goal ? <P>{L(`q.goal.${goal}` as Parameters<typeof t>[1])}</P> : null}
          </Card>
        </>
      );
  }

  return <Screen footer={footer}>{body}</Screen>;
}
