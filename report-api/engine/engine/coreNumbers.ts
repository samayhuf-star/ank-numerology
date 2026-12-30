// Step-by-step reduction text for the chart. Matches mulank, bhagyank, and personalYear.
import { bhagyank, mulank, personalYear, reduce } from './numerology.ts';

export type CoreWorking = { label: string; value: number; chain: string };

/** `19 → 1 + 9 = 10 → 1`. A single digit stays as itself. The last step is the final digit. */
export function reductionText(n: number): string {
  const start = Math.abs(Math.trunc(n));
  if (!Number.isFinite(start)) return '';
  if (start <= 9) return String(start);
  const steps = [String(start)];
  let x = start;
  let first = true;
  while (x > 9) {
    const digits = String(x).split('').map(Number);
    const sum = digits.reduce((a, b) => a + b, 0);
    if (first || sum > 9) {
      steps.push(`${digits.join(' + ')} = ${sum}`);
      first = false;
      if (sum <= 9) break;
    } else {
      steps.push(String(sum));
      break;
    }
    x = sum;
  }
  return steps.join(' → ');
}

export function mulankWorking(day: number): CoreWorking {
  return { label: 'Mulank', value: mulank(day), chain: reductionText(day) };
}

export function bhagyankWorking(day: number, month: number, year: number): CoreWorking {
  const digits = `${day}${month}${year}`.replace(/\D/g, '').split('').map(Number);
  const sum = digits.reduce((a, b) => a + b, 0);
  const chain = digits.length ? `${digits.join(' + ')} = ${reductionText(sum)}` : reductionText(sum);
  return { label: 'Bhagyank', value: bhagyank(day, month, year), chain };
}

export function personalYearWorking(day: number, month: number, calendarYear: number): CoreWorking {
  const d = reduce(day);
  const m = reduce(month);
  const y = reduce(calendarYear);
  const total = d + m + y;
  const chain = `Day ${reductionText(day)} · Month ${reductionText(month)} · Year ${reductionText(calendarYear)} · ${d} + ${m} + ${y} = ${reductionText(total)}`;
  return { label: 'Personal Year', value: personalYear(day, month, calendarYear), chain };
}
