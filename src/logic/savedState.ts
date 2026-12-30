// Reads the saved app state, including state written by older versions (live 1.0.2). Pure, so updates can be tested.
import type { Order, Profile, State } from '../store';
import { newUsage } from './entitlements.ts';
import { DEFAULT_REMINDERS, normalizeNotif } from '../services/reminders.ts';

export const initialState: State = {
  loaded: false, onboarded: false, language: 'en', focus: [], profiles: [], activeId: null,
  usage: newUsage(), ent: { reportBuyer: false, pro: false }, paidProfiles: [], unusedReports: 0,
  notif: DEFAULT_REMINDERS, startDay: 0, lastOpenDay: 0, email: '', pendingOrders: [],
};

export function decodeState(raw: string | null): State {
  if (raw === null) return { ...initialState, loaded: true };
  const saved = JSON.parse(raw);
  if (!saved || typeof saved !== 'object' || Array.isArray(saved) || !Array.isArray(saved.profiles)) throw new Error('Invalid saved history');
  if (!saved.profiles.every((p: Profile) => p && typeof p.id === 'string' && typeof p.name === 'string' && Number.isInteger(p.day) && Number.isInteger(p.month) && Number.isInteger(p.year))) throw new Error('Invalid saved profile');
  if (saved.pendingOrders !== undefined && (!Array.isArray(saved.pendingOrders) || !saved.pendingOrders.every((o: Order) => o && typeof o.id === 'string' && typeof o.email === 'string' && typeof o.appUserId === 'string' && o.profile && typeof o.profile.id === 'string' && typeof o.profile.name === 'string' && Number.isFinite(o.createdAt)))) throw new Error('Invalid orders');
  return { ...initialState, ...saved, loaded: true, ent: { ...initialState.ent, ...saved.ent }, notif: normalizeNotif(saved.notif && typeof saved.notif === 'object' ? saved.notif : undefined) };
}

/** State after "Delete my data". Ank Pro belongs to the Apple ID, not to the deleted profiles, so it stays. */
export const freshState = (pro = false): State => ({ ...initialState, usage: newUsage(), ent: { reportBuyer: false, pro }, loaded: true });
