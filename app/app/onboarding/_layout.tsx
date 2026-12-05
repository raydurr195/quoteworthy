import { Stack } from 'expo-router';
import { color } from '@/theme/tokens';

export default function OnboardingLayout() {
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: color.bg }, headerShadowVisible: false, headerTintColor: color.ink, contentStyle: { backgroundColor: color.bg }, headerBackButtonDisplayMode: 'minimal', gestureEnabled: false }}>
      <Stack.Screen name="index" options={{ title: '', headerShown: false }} />
      <Stack.Screen name="region" options={{ title: '' }} />
      <Stack.Screen name="rate" options={{ title: '' }} />
      <Stack.Screen name="business" options={{ title: '' }} />
    </Stack>
  );
}
