import { Redirect } from 'expo-router';
import { useStore } from '../store';

export default function Index() {
  const { s } = useStore();
  if (!s.onboarded) return <Redirect href="/onboarding" />;
  return <Redirect href="/(tabs)/today" />;
}