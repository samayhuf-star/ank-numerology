// The Complete Report: one dense report built from the full chart (see dense.ts).
import { buildDense } from './dense.ts';
import type { Page } from './fullReport.ts';

export type Who = { name: string; day: number; month: number; year: number };

export function buildComplete(b: Who, now: Date): Page[] { return buildDense(b, now); }
