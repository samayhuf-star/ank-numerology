import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { Glass, Picker } from './ui';

export function BirthFields({ d, m, y, setD, setM, setY, lang, errors, labels, glass = false }: {
  d: string; m: string; y: string;
  setD: (v: string) => void; setM: (v: string) => void; setY: (v: string) => void;
  lang: string;
  errors?: { day?: string; month?: string; year?: string };
  labels: { day: string; month: string; year: string };
  /** Frosted card. Used on the birth-details onboarding step. */
  glass?: boolean;
}) {
  const { width } = useWindowDimensions();
  const stack = width < 390;
  const month = parseInt(m, 10);
  const year = parseInt(y, 10);
  const dim = (month >= 1 && month <= 12 && year >= 1900) ? new Date(Date.UTC(year, month, 0)).getUTCDate() : 31;
  const monthName = (n: string) => new Date(2000, +n - 1, 1).toLocaleString(lang, { month: 'long' });
  const fields = (
    <>
      <Picker label={labels.day} value={d} options={Array.from({ length: dim }, (_, i) => String(i + 1))} onChange={setD} error={errors?.day} />
      <Picker label={labels.month} value={m} options={Array.from({ length: 12 }, (_, i) => String(i + 1))} display={monthName} onChange={setM} error={errors?.month} />
      <Picker label={labels.year} value={y} options={Array.from({ length: new Date().getFullYear() - 1899 }, (_, i) => String(new Date().getFullYear() - i))} onChange={setY} error={errors?.year} />
    </>
  );
  const row = stack ? <View style={{ gap: 10 }}>{fields}</View> : <View style={{ flexDirection: 'row', gap: 10 }}>{fields}</View>;
  if (!glass) return row;
  return <Glass alert={!!(errors?.day || errors?.month || errors?.year)}>{row}</Glass>;
}
