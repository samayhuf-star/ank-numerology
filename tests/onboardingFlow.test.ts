import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOALS, LAST_STEP, ONBOARDING_SCREENS, STEP, canFinish, canGoBack, canSkip, clampStep, draftReducer, finishResult,
  firstInvalidStep, initialDraft, isDateOk, isNameOk, nextStep, prevStep, stepValid, type Draft, type DraftAction,
} from '../src/logic/onboardingFlow.ts';

const NOW = 2026;
const run = (d: Draft, ...a: DraftAction[]) => a.reduce(draftReducer, d);
const filled = () => run(initialDraft('en'),
  { type: 'name', value: 'Asha Verma' }, { type: 'date', d: '14', m: '03', y: '1990' });

test('there are 9 screens and the goal question has its own screen', () => {
  assert.equal(ONBOARDING_SCREENS, 9);
  assert.equal(LAST_STEP, 8);
  assert.equal(STEP.goal, 4);
  assert.equal(GOALS.length, 5);
});

test('name and birth date validation', () => {
  assert.equal(isNameOk('Asha Verma'), true);
  assert.equal(isNameOk('A'), false);
  assert.equal(isNameOk('12 !'), false);
  assert.equal(isDateOk({ d: '14', m: '03', y: '1990' }, NOW), true);
  assert.equal(isDateOk({ d: '31', m: '02', y: '1990' }, NOW), false);
  assert.equal(isDateOk({ d: '', m: '03', y: '1990' }, NOW), false);
  assert.equal(isDateOk({ d: '1', m: '1', y: '1899' }, NOW), false);
  assert.equal(isDateOk({ d: '1', m: '1', y: '2027' }, NOW), false);
});

test('step validity: name/dob block, goal needs a choice, others are free', () => {
  const empty = initialDraft();
  assert.equal(stepValid(STEP.name, empty, NOW), false);
  assert.equal(stepValid(STEP.birth, empty, NOW), false);
  assert.equal(stepValid(STEP.goal, empty, NOW), false);
  assert.equal(stepValid(STEP.goal, run(empty, { type: 'goal', value: 'love' }), NOW), true);
  for (const s of [STEP.welcome, STEP.language, STEP.reminders, STEP.loShu, STEP.nameNumbers, STEP.ready]) {
    assert.equal(stepValid(s, empty, NOW), true);
  }
  assert.equal(stepValid(STEP.name, filled(), NOW), true);
  assert.equal(stepValid(STEP.birth, filled(), NOW), true);
});

test('next/prev are clamped, back exists after the first screen, skip never on name/dob', () => {
  assert.equal(nextStep(0), 1);
  assert.equal(nextStep(LAST_STEP), LAST_STEP);
  assert.equal(prevStep(0), 0);
  assert.equal(prevStep(5), 4);
  assert.equal(canGoBack(0), false);
  for (let s = 1; s <= LAST_STEP; s++) assert.equal(canGoBack(s), true);
  assert.equal(canSkip(STEP.name), false);
  assert.equal(canSkip(STEP.birth), false);
  assert.equal(canSkip(STEP.goal), true);
  assert.equal(canSkip(STEP.reminders), true);
  assert.equal(clampStep(99), 8);
  assert.equal(clampStep(-3), 0);
  assert.equal(clampStep(NaN), 0);
});

test('reducer updates fields, toggles goal, resets', () => {
  let d = initialDraft('hi');
  assert.equal(d.lang, 'hi');
  d = run(d, { type: 'date', d: '5' }, { type: 'date', m: '7' }, { type: 'date', y: '1980' });
  assert.deepEqual([d.d, d.m, d.y], ['5', '7', '1980']);
  d = run(d, { type: 'goal', value: 'love' });
  assert.equal(d.goal, 'love');
  d = run(d, { type: 'goal', value: 'love' });
  assert.equal(d.goal, '');
  d = run(d, { type: 'reminders', value: false }, { type: 'lang', value: 'en' });
  assert.equal(d.reminders, false);
  assert.deepEqual(draftReducer(d, { type: 'reset', lang: 'en' }), initialDraft('en'));
});

test('finish never silently no-ops: reports the offending step', () => {
  const noName = run(initialDraft(), { type: 'date', d: '14', m: '3', y: '1990' }, { type: 'goal', value: 'love' });
  assert.deepEqual(finishResult(noName, NOW), { ok: false, step: STEP.name });
  const noDob = run(initialDraft(), { type: 'name', value: 'Asha Verma' }, { type: 'goal', value: 'love' });
  assert.deepEqual(finishResult(noDob, NOW), { ok: false, step: STEP.birth });
  assert.equal(firstInvalidStep(initialDraft(), NOW), STEP.name);
  assert.equal(canFinish(noDob, NOW), false);
});

test('regression: goal picked + Let\'s begin on the last step completes with name/dob retained', () => {
  let d = initialDraft('en');
  let step: number = STEP.welcome;
  const advance = () => { assert.equal(stepValid(step, d, NOW), true, `step ${step} should allow next`); step = nextStep(step); };
  advance();                                              // welcome -> language
  d = run(d, { type: 'lang', value: 'en' }); advance();   // language -> name
  d = run(d, { type: 'name', value: 'Asha Verma' }); advance();
  d = run(d, { type: 'date', d: '14', m: '03', y: '1990' }); advance();
  d = run(d, { type: 'goal', value: 'love' }); advance(); // goal -> reminders
  advance(); advance(); advance();                        // reminders, Lo Shu, name numbers
  assert.equal(step, STEP.ready);
  const r = finishResult(d, NOW);
  assert.deepEqual(r, { ok: true });
  assert.equal(d.name, 'Asha Verma');
  assert.deepEqual([d.d, d.m, d.y], ['14', '03', '1990']);
  assert.equal(d.goal, 'love');
  // going back and forward keeps everything
  step = prevStep(prevStep(step)); step = nextStep(nextStep(step));
  assert.equal(canFinish(d, NOW), true);
});

test('a birth date later this year is refused; accents count as letters; digits do not', () => {
  const now = new Date(2026, 11, 30, 12);
  assert.equal(isDateOk({ d: '30', m: '12', y: '2026' }, 2026, now), true);
  assert.equal(isDateOk({ d: '31', m: '12', y: '2026' }, 2026, now), false);
  assert.equal(isNameOk('12345'), false);
  assert.equal(isNameOk('Éa'), true);
  assert.equal(isNameOk('अमित'), false);
});
