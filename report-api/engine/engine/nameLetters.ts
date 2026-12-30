// Letter values for the unlocked name checker. Chaldean and Western use the same cleaned letters.
import { CHALDEAN, PYTHAGOREAN, chaldeanName, letterChars, pythagoreanName } from './numerology.ts';

export type LetterValue = { letter: string; chaldean: number; western: number };

export type NameComparison = {
  chaldean: { reduced: number; compound: number | null };
  western: { reduced: number; compound: number | null };
  letters: LetterValue[];
  alignment: string;
};

export function letterBreakdown(name: string): LetterValue[] {
  return letterChars(name).map((letter) => ({ letter, chaldean: CHALDEAN[letter], western: PYTHAGOREAN[letter] }));
}

export function nameComparison(name: string): NameComparison {
  const ch = chaldeanName(name);
  const py = pythagoreanName(name);
  const same = ch.value === py.expression;
  return {
    chaldean: { reduced: ch.value, compound: ch.compound },
    western: { reduced: py.expression, compound: py.totals.expression > 9 ? py.totals.expression : null },
    letters: letterBreakdown(name),
    alignment: same
      ? 'Both systems reduce to the same number.'
      : `Chaldean ${ch.value} and Western ${py.expression} read these letters differently.`,
  };
}
