// Earlier versions offered a 7-day Lifetime trial run by the app. It is no longer offered (trials come only from the App Store).
// A trial that already started is still honoured until it ends.
import * as SecureStore from 'expo-secure-store';

const KEY = 'ank.lifetimeTrial.v1';
const MS_PER_DAY = 86_400_000;
export const LIFETIME_TRIAL_DAYS = 7;

interface LifetimeTrialRecord {
  startedAt: number;
  consumed: true;
}

export type LifetimeTrialStatus = {
  eligible: boolean;
  active: boolean;
  expired: boolean;
  endsAt: number | null;
};

async function readRecord(): Promise<LifetimeTrialRecord | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LifetimeTrialRecord;
    if (!parsed?.startedAt || parsed.consumed !== true) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getLifetimeTrialStatus(now = Date.now()): Promise<LifetimeTrialStatus> {
  const record = await readRecord();
  if (!record) return { eligible: true, active: false, expired: false, endsAt: null };
  const endsAt = record.startedAt + LIFETIME_TRIAL_DAYS * MS_PER_DAY;
  const active = now < endsAt;
  return { eligible: false, active, expired: !active, endsAt };
}
