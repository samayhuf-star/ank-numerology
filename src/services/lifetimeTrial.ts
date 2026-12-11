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

export async function startLifetimeTrial(now = Date.now()): Promise<LifetimeTrialStatus> {
  const current = await getLifetimeTrialStatus(now);
  if (!current.eligible || current.active) return current;
  const record: LifetimeTrialRecord = { startedAt: now, consumed: true };
  await SecureStore.setItemAsync(KEY, JSON.stringify(record));
  const endsAt = now + LIFETIME_TRIAL_DAYS * MS_PER_DAY;
  return { eligible: false, active: true, expired: false, endsAt };
}

export async function isLifetimeTrialPro(now = Date.now()): Promise<boolean> {
  const status = await getLifetimeTrialStatus(now);
  return status.active;
}