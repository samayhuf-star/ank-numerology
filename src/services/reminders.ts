// Local notification plan. Pure: no Expo, no I/O. The app cancels pending reminders and schedules this list.
import { DAY_GOOD, DIGIT_MISSING, YEAR_THEME, luckyColourShort } from '../content/en.ts';
import { daysIndex, todayNumber } from '../engine/cycles.ts';
import { loShuGrid } from '../engine/numerology.ts';
import { missingDigits } from '../engine/loshu.ts';
import { plan, type NudgeContext } from '../engine/nudges.ts';
import { reading } from '../engine/reading.ts';

export const REMINDER_HORIZON_DAYS = 14;
export const MAX_PENDING = 60;

export type ReminderPrefs = {
  daily: boolean;
  /** Gentle practice for a missing Lo Shu digit. */
  practice: boolean;
  /** Sunday preview of the week ahead, at the chosen reminder time. */
  weekly: boolean;
  /** Monthly Personal Year reflection, on the 1st. */
  yearNote: boolean;
  tips: 'unset' | 'yes' | 'no';
  time: string;
};

export const DEFAULT_REMINDERS: ReminderPrefs = {
  daily: false, practice: false, weekly: false, yearNote: false, tips: 'unset', time: '08:00',
};

export type BirthProfile = { name: string; day: number; month: number; year: number };

export type PlannedReminder = {
  kind: 'daily' | 'practice' | 'weekly' | 'year' | 'tips';
  title: string;
  body: string;
  date: Date;
  data: Record<string, string>;
};

const TIPS = new Set(['unset', 'yes', 'no']);
const RANK: Record<PlannedReminder['kind'], number> = { daily: 0, weekly: 1, year: 2, practice: 3, tips: 4 };

export function parseReminderTime(hhmm: string): { h: number; m: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm ?? '').trim());
  if (!match) return { h: 8, m: 0 };
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h > 23 || m > 59) return { h: 8, m: 0 };
  return { h, m };
}

export function normalizeNotif(saved?: Partial<ReminderPrefs> | null): ReminderPrefs {
  const src = saved ?? {};
  const legacyPeriodic = src.practice === undefined && src.weekly === undefined && src.yearNote === undefined;
  const daily = src.daily === true;
  const { h, m } = parseReminderTime(typeof src.time === 'string' ? src.time : '');
  return {
    daily,
    practice: src.practice === undefined ? legacyPeriodic && daily : src.practice === true,
    weekly: src.weekly === undefined ? legacyPeriodic && daily : src.weekly === true,
    yearNote: src.yearNote === undefined ? legacyPeriodic && daily : src.yearNote === true,
    tips: TIPS.has(src.tips ?? '') ? src.tips! : 'unset',
    time: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
  };
}

export function atLocal(base: Date, addDays: number, h: number, m: number) {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + addDays, h, m, 0, 0);
}

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`;
};

export function dailyInsight(personalDay: number, colour: string) {
  const note = DAY_GOOD[personalDay];
  return {
    title: `Your Day Today · ${personalDay}`,
    body: clip(`Personal Day ${personalDay}. Good for ${note.good}. Go easy on ${note.easy}. Lucky colour: ${colour}.`, 180),
  };
}

export function practiceInsight(digit: number) {
  const note = DIGIT_MISSING[digit];
  return {
    title: clip(`Missing ${digit}: a small practice`, 60),
    body: clip(`Your Lo Shu grid is missing ${digit} (${note.area}). A traditional prompt: ${note.practice}.`, 180),
  };
}

export function weeklyInsight(personalYear: number, personalDay: number) {
  const theme = YEAR_THEME[personalYear];
  return {
    title: clip(`Week ahead · ${theme.name}`, 60),
    body: clip(`Personal Year ${personalYear}: ${theme.focus}. This Sunday is a Personal Day ${personalDay}. A prompt for the week, not a prediction.`, 180),
  };
}

export function yearInsight(personalYear: number) {
  const theme = YEAR_THEME[personalYear];
  return {
    title: clip(`Personal Year ${personalYear} · ${theme.name}`, 60),
    body: clip(`A monthly reflection for your Personal Year of ${theme.name}. ${theme.focus}.`, 180),
  };
}

function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Everything a tip says is worked out for the day it is shown, not the day it was scheduled. */
function tipsContext(profile: BirthProfile, date: Date): NudgeContext {
  const t = todayNumber(profile.day, profile.month, date);
  const next = todayNumber(profile.day, profile.month, new Date(date.getFullYear(), date.getMonth() + 1, 1, 12));
  return {
    firstName: profile.name.split(' ')[0] || 'there',
    personalDay: t.day,
    nextMonthNumber: next.month,
    missing: reading(profile, date).missing,
    luckyColour: luckyColourShort(t.day),
  };
}

/** Tips come four hours after the reminder, but never after 21:59 and never past midnight. */
export const tipHour = (h: number) => Math.min(h + 4, 21);

export function buildReminderPlan(opts: {
  now: Date;
  profile: BirthProfile | null;
  prefs: ReminderPrefs;
  tipsAllowed: boolean;
  nudge: { startDay: number; lastOpenDay: number };
  horizonDays?: number;
}): PlannedReminder[] {
  const { now, profile, prefs } = opts;
  if (!profile) return [];
  const horizon = opts.horizonDays ?? REMINDER_HORIZON_DAYS;
  const { h, m } = parseReminderTime(prefs.time);
  const first = atLocal(now, 0, h, m) > now ? 0 : 1;
  const out: PlannedReminder[] = [];
  const quiet = new Set<string>();

  if (prefs.daily) {
    for (let i = first; i < first + horizon; i++) {
      const date = atLocal(now, i, h, m);
      if (date <= now) continue;
      const t = todayNumber(profile.day, profile.month, date);
      out.push({ kind: 'daily', date, ...dailyInsight(t.day, luckyColourShort(t.day)), data: { kind: 'daily' } });
    }
  }

  if (prefs.weekly) {
    let sent = 0;
    for (let i = 0; i < horizon + 14 && sent < 3; i++) {
      const base = atLocal(now, i, h, m);
      if (base.getDay() !== 0) continue;
      const date = new Date(base.getTime() + 25 * 60 * 1000);
      if (date <= now) continue;
      const t = todayNumber(profile.day, profile.month, base);
      out.push({ kind: 'weekly', date, ...weeklyInsight(t.year, t.day), data: { kind: 'weekly' } });
      quiet.add(dayKey(base));
      sent++;
    }
  }

  if (prefs.yearNote) {
    let sent = 0;
    for (let k = 0; k < 6 && sent < 3; k++) {
      const base = new Date(now.getFullYear(), now.getMonth() + k, 1, h, m, 0, 0);
      const date = new Date(base.getTime() + 70 * 60 * 1000);
      if (date <= now) continue;
      const t = todayNumber(profile.day, profile.month, base);
      out.push({ kind: 'year', date, ...yearInsight(t.year), data: { kind: 'year' } });
      quiet.add(dayKey(base));
      sent++;
    }
  }

  if (prefs.practice) {
    const missing = missingDigits(loShuGrid(profile.day, profile.month, profile.year));
    let sent = 0;
    for (let i = first; missing.length > 0 && i < first + horizon && sent < 4; i += 3) {
      const base = atLocal(now, i, h, m);
      if (quiet.has(dayKey(base))) continue;
      const date = new Date(base.getTime() + 110 * 60 * 1000);
      if (date <= now) continue;
      const digit = missing[sent % missing.length];
      out.push({ kind: 'practice', date, ...practiceInsight(digit), data: { kind: 'practice', digit: String(digit) } });
      sent++;
    }
  }

  if (prefs.tips === 'yes' && opts.tipsAllowed) {
    const today = daysIndex(now);
    const state = { optedIn: true, purchased: false, startDay: opts.nudge.startDay || today, lastOpenDay: opts.nudge.lastOpenDay || today };
    for (let i = first; i < first + horizon; i++) {
      const date = atLocal(now, i, tipHour(h), m);
      if (date <= now) continue;
      const ctx = tipsContext(profile, date);
      for (const nd of plan(state, today + i, 1, ctx)) {
        out.push({
          kind: 'tips',
          date,
          title: nd.title,
          body: nd.body,
          data: { kind: 'tips', screen: 'name-report', angle: nd.angle, firstName: ctx.firstName },
        });
      }
    }
  }

  return out
    .sort((a, b) => RANK[a.kind] - RANK[b.kind] || a.date.getTime() - b.date.getTime())
    .slice(0, MAX_PENDING)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}
