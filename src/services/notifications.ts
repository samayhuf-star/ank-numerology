import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { buildReminderPlan } from './reminders.ts';
import type { State, Profile } from '../store';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

const CHANNEL = 'daily';

export async function ensureChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Numerology reminders', importance: AndroidImportance.DEFAULT });
  }
}
export async function requestPermission(): Promise<boolean> {
  await ensureChannel();
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted || cur.ios?.status === IosAuthorizationStatus.AUTHORIZED) return true;
  const r = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: true } });
  return r.granted || r.ios?.status === IosAuthorizationStatus.AUTHORIZED;
}

/** Rolling local schedule. iOS keeps at most 64 pending notifications, so the plan stays under that and refreshes on open. */
let scheduleTail: Promise<void> = Promise.resolve();
let revision = 0;
export function reschedule(s: State, p: Profile | null, now = new Date()): Promise<number> {
  if (Platform.OS === 'web') return Promise.resolve(0);
  const request = ++revision;
  const run = scheduleTail.then(async () => {
    if (request !== revision) return 0;
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (request !== revision) return 0;
    return schedule(s, p, now, () => request === revision);
  });
  scheduleTail = run.then(() => {}, () => {});
  return run;
}
export function cancelAllReminders(): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  ++revision;
  const run = scheduleTail.then(() => Notifications.cancelAllScheduledNotificationsAsync());
  scheduleTail = run.catch(() => {});
  return run;
}
async function schedule(s: State, p: Profile | null, now: Date, current: () => boolean): Promise<number> {
  const notes = buildReminderPlan({
    now,
    profile: p,
    prefs: s.notif,
    tipsAllowed: s.ent.reportBuyer === false && s.paidProfiles.length === 0,
    nudge: { startDay: s.startDay, lastOpenDay: s.lastOpenDay },
  });
  let n = 0;
  const trigger = (date: Date) => ({ type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL } as const);
  for (const note of notes) {
    if (!current()) return n;
    await Notifications.scheduleNotificationAsync({
      content: { title: note.title, body: note.body, data: note.data },
      trigger: trigger(note.date),
    });
    n++;
  }
  return n;
}
