import { Redirect } from 'expo-router';
import { useStore } from '../store';

export default function Index() {
  const { s } = useStore();
  if (!s.onboarded) {
    if (!s.paywallFirstLaunchSeen && !s.ent.pro) {
      return <Redirect href="/paywall?placement=first_launch" />;
    }
    return <Redirect href="/onboarding" />;
  }
  return <Redirect href="/(tabs)/today" />;
}