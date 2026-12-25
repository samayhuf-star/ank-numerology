import { AndroidImportance, setNotificationChannelAsync } from 'expo-notifications';

export async function ensureChannel(id: string): Promise<void> {
  await setNotificationChannelAsync(id, { name: 'Numerology reminders', importance: AndroidImportance.DEFAULT });
}
