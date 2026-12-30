import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_GOOD, DIGIT_MISSING, YEAR_THEME, luckyColourShort } from '../src/content/en.ts';
import { todayNumber } from '../src/engine/cycles.ts';
import { loShuGrid } from '../src/engine/numerology.ts';
import { missingDigits } from '../src/engine/loshu.ts';
import {
  MAX_PENDING, buildReminderPlan, dailyInsight, normalizeNotif, parseReminderTime, practiceInsight, weeklyInsight, yearInsight,
  type BirthProfile, type ReminderPrefs,
} from '../src/services/reminders.ts';

const now = new Date(2026, 5, 15, 9, 30, 0);
const profile: BirthProfile = { name: 'Aarav Sharma', day: 17, month: 8, year: 1992 };
const off: ReminderPrefs = { daily: false, practice: false, weekly: false, yearNote: false, tips: 'no', time: '08:00' };
const nudge = { startDay: 0, lastOpenDay: 0 };

function plan(over: Partial<Parameters<typeof buildReminderPlan>[0]> = {}) {
  return buildReminderPlan({ now, profile, prefs: { ...off, daily: true }, tipsAllowed: false, nudge, ...over });
}

const BANNED = /artificial intelligence|\bAI\b|diagnos|prescription|medical advice|cure your/i;

test('invalid reminder times fall back to 8:00', () => {
  assert.deepEqual(parseReminderTime(''), { h: 8, m: 0 });
  assert.deepEqual(parseReminderTime('25:00'), { h: 8, m: 0 });
  assert.deepEqual(parseReminderTime('7:05'), { h: 7, m: 5 });
  assert.equal(normalizeNotif({ daily: true, time: 'nope' }).time, '08:00');
});

test('legacy daily opt-in also turns on the periodic notes', () => {
  const n = normalizeNotif({ daily: true, tips: 'no', time: '8:00' });
  assert.equal(n.practice, true);
  assert.equal(n.weekly, true);
  assert.equal(n.yearNote, true);
  assert.equal(n.time, '08:00');
  assert.equal(normalizeNotif({ daily: false, tips: 'unset', time: '18:30' }).practice, false);
  assert.equal(normalizeNotif({ daily: true, practice: false, weekly: true, yearNote: false, tips: 'yes', time: '09:15' }).practice, false);
});

test('daily notes cover the next 14 mornings with Personal Day, caution and lucky colour', () => {
  const notes = plan();
  assert.equal(notes.length, 14);
  assert.equal(notes[0].date.getDate(), 16);
  assert.equal(notes[0].date.getHours(), 8);
  assert.equal(notes[0].date.getMinutes(), 0);
  for (const note of notes) {
    assert.equal(note.kind, 'daily');
    assert.ok(note.date > now);
    const day = todayNumber(profile.day, profile.month, note.date).day;
    const copy = dailyInsight(day, luckyColourShort(day));
    assert.equal(note.title, copy.title);
    assert.match(note.body, new RegExp(`Personal Day ${day}`));
    assert.match(note.body, /Good for/);
    assert.match(note.body, /Go easy on/);
    assert.match(note.body, new RegExp(`Lucky colour: ${luckyColourShort(day).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    assert.ok(note.body.includes(DAY_GOOD[day].good.split(',')[0]));
  }
});

test('a different birth date changes the Personal Day copy', () => {
  const early = plan({ profile: { ...profile, day: 1 } })[0];
  const later = plan({ profile: { ...profile, day: 9 } })[0];
  const a = todayNumber(1, profile.month, early.date).day;
  const b = todayNumber(9, profile.month, later.date).day;
  assert.notEqual(a, b);
  assert.notEqual(early.body, later.body);
  assert.match(early.body, new RegExp(`Personal Day ${a}`));
});

test('today is included when the reminder time is still ahead', () => {
  const morning = new Date(2026, 5, 15, 7, 0, 0);
  const notes = plan({ now: morning });
  assert.equal(notes[0].date.getDate(), 15);
  assert.equal(notes.length, 14);
});

test('missing-digit practice is periodic, tailored, and absent from a full grid', () => {
  const notes = plan({ prefs: { ...off, practice: true } });
  const missing = missingDigits(loShuGrid(profile.day, profile.month, profile.year));
  assert.ok(missing.length > 0);
  assert.equal(notes.length, 4);
  notes.forEach((note, i) => {
    const digit = missing[i % missing.length];
    assert.equal(note.kind, 'practice');
    assert.equal(note.body, practiceInsight(digit).body);
    assert.ok(note.body.includes(DIGIT_MISSING[digit].practice));
    assert.equal(note.date.getHours(), 9);
    assert.equal(note.date.getMinutes(), 50);
  });
  const full = plan({ prefs: { ...off, practice: true }, profile: { name: 'Full Grid', day: 19, month: 8, year: 234567 } });
  assert.equal(missingDigits(loShuGrid(19, 8, 234567)).length, 0);
  assert.equal(full.length, 0);
});

test('weekly highlights fall on Sunday and year notes fall on the 1st', () => {
  const notes = plan({ prefs: { ...off, weekly: true, yearNote: true } });
  const weekly = notes.filter((n) => n.kind === 'weekly');
  const years = notes.filter((n) => n.kind === 'year');
  assert.ok(weekly.length >= 2 && weekly.length <= 3);
  for (const note of weekly) {
    assert.equal(new Date(note.date.getTime() - 25 * 60 * 1000).getDay(), 0);
    const base = new Date(note.date.getTime() - 25 * 60 * 1000);
    const t = todayNumber(profile.day, profile.month, base);
    assert.equal(note.body, weeklyInsight(t.year, t.day).body);
    assert.match(note.body, /not a prediction/);
  }
  assert.equal(years.length, 3);
  for (const note of years) {
    const base = new Date(note.date.getTime() - 70 * 60 * 1000);
    assert.equal(base.getDate(), 1);
    const py = todayNumber(profile.day, profile.month, base).year;
    assert.equal(note.title, yearInsight(py).title);
    assert.ok(note.body.includes(YEAR_THEME[py].name));
  }
});

test('turned-off reminders schedule nothing, including after a profile exists', () => {
  assert.deepEqual(plan({ prefs: off, profile }), []);
  assert.deepEqual(plan({ profile: null, prefs: { ...off, daily: true, practice: true, weekly: true, yearNote: true, tips: 'yes' } }), []);
});

test('name-report tips stay opt-in and stop once a report is purchased', () => {
  const recent = { startDay: 10_000, lastOpenDay: 10_000 };
  const yes = plan({
    prefs: { ...off, tips: 'yes' },
    tipsAllowed: true,
    nudge: recent,
    now,
  });
  assert.equal(yes.length, 0, 'idle users do not get tips');
  const active = buildReminderPlan({
    now, profile, prefs: { ...off, tips: 'yes' }, tipsAllowed: true,
    nudge: { startDay: 0, lastOpenDay: Number.MAX_SAFE_INTEGER },
  });
  assert.ok(active.some((n) => n.kind === 'tips' && n.data.screen === 'name-report'));
  const bought = buildReminderPlan({
    now, profile, prefs: { ...off, daily: true, tips: 'yes' }, tipsAllowed: false,
    nudge: { startDay: 0, lastOpenDay: Number.MAX_SAFE_INTEGER },
  });
  assert.equal(bought.some((n) => n.kind === 'tips'), false);
  assert.ok(bought.every((n) => n.kind === 'daily'));
});

test('the combined plan stays within the iOS pending cap and avoids medical or AI claims', () => {
  const notes = buildReminderPlan({
    now, profile,
    prefs: { daily: true, practice: true, weekly: true, yearNote: true, tips: 'yes', time: '08:00' },
    tipsAllowed: true,
    nudge: { startDay: 0, lastOpenDay: Number.MAX_SAFE_INTEGER },
    horizonDays: 40,
  });
  assert.ok(notes.length > 0 && notes.length <= MAX_PENDING);
  assert.ok(notes.some((n) => n.kind === 'daily'));
  const ordered = [...notes].sort((a, b) => a.date.getTime() - b.date.getTime());
  assert.deepEqual(notes.map((n) => n.date.getTime()), ordered.map((n) => n.date.getTime()));
  for (const note of notes) {
    assert.doesNotMatch(`${note.title} ${note.body}`, BANNED);
    assert.ok(note.title.length <= 60);
    assert.ok(note.body.length <= 180);
  }
});

test('tips use the numbers of the day they appear and never arrive at night', () => {
  const start = new Date(2027, 0, 31, 9, 30); // the 31st: "31 days later" used to skip February
  const at = (time: string) => buildReminderPlan({ now: start, profile, prefs: { ...off, tips: 'yes', time }, tipsAllowed: true, nudge: { startDay: 0, lastOpenDay: Number.MAX_SAFE_INTEGER } }).filter((x) => x.kind === 'tips');
  const tips = at('08:00');
  for (const tip of tips) {
    const t = todayNumber(profile.day, profile.month, tip.date);
    if (tip.data.angle === 'personalDay') assert.match(tip.title, new RegExp(`Today is a ${t.day} day`));
    if (tip.data.angle === 'forecast') assert.match(tip.title, new RegExp(`is a ${todayNumber(profile.day, profile.month, new Date(tip.date.getFullYear(), tip.date.getMonth() + 1, 1)).month} month`));
    if (tip.data.angle === 'luckyColour') assert.ok(tip.title.includes(luckyColourShort(t.day)));
  }
  assert.ok(tips.some((x) => x.data.angle === 'personalDay') && tips.some((x) => x.data.angle === 'forecast'));
  for (const time of ['20:00', '21:30', '23:00']) for (const tip of at(time)) assert.equal(tip.date.getHours(), 21, time);
});
