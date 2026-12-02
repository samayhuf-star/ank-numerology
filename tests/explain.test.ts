import test from 'node:test';
import assert from 'node:assert/strict';
import { bhagyank, mulank, personalYear } from '../src/engine/numerology.ts';
import { bhagyankWorking, mulankWorking, personalYearWorking, reductionText } from '../src/engine/coreNumbers.ts';
import { letterBreakdown, nameComparison } from '../src/engine/nameLetters.ts';

test('mulank chain shows each reduction, including 19 → 1 + 9 = 10 → 1', () => {
  assert.equal(reductionText(19), '19 → 1 + 9 = 10 → 1');
  assert.equal(reductionText(9), '9');
  assert.equal(reductionText(27), '27 → 2 + 7 = 9');
  const m = mulankWorking(19);
  assert.equal(m.value, 1);
  assert.equal(m.value, mulank(19));
  assert.equal(m.chain, '19 → 1 + 9 = 10 → 1');
});

test('bhagyank chain adds every birth-date digit, then reduces', () => {
  const b = bhagyankWorking(27, 3, 1990);
  assert.equal(b.value, bhagyank(27, 3, 1990));
  assert.equal(b.chain, '2 + 7 + 3 + 1 + 9 + 9 + 0 = 31 → 3 + 1 = 4');
  assert.equal(b.value, 4);
});

test('personal year chain uses day, month, and calendar year and matches the engine', () => {
  const samples = [
    [19, 8, 2026],
    [27, 3, 1990],
    [1, 1, 2000],
    [29, 2, 2024],
  ] as const;
  for (const [day, month, year] of samples) {
    const w = personalYearWorking(day, month, year);
    assert.equal(w.value, personalYear(day, month, year));
    assert.ok(w.chain.includes(`Day ${reductionText(day)}`));
    assert.ok(w.chain.endsWith(String(w.value)));
  }
  const shown = personalYearWorking(19, 8, 2026);
  assert.match(shown.chain, /19 → 1 \+ 9 = 10 → 1/);
  assert.match(shown.chain, /1 \+ 8 \+ 1 = 10 → 1 \+ 0 = 1/);
});

test('letter breakdown lists Chaldean and Western values for every letter', () => {
  assert.deepEqual(letterBreakdown('A b!'), [
    { letter: 'A', chaldean: 1, western: 1 },
    { letter: 'B', chaldean: 2, western: 2 },
  ]);
  const z = letterBreakdown('Z')[0];
  assert.equal(z.chaldean, 7);
  assert.equal(z.western, 8);
  const same = nameComparison('A');
  assert.equal(same.chaldean.reduced, 1);
  assert.equal(same.western.reduced, 1);
  assert.equal(same.alignment, 'Both systems reduce to the same number.');
  const split = nameComparison('Z');
  assert.match(split.alignment, /Chaldean 7 and Western 8/);
  assert.equal(split.letters.length, 1);
  assert.equal(split.chaldean.compound, null);
});
