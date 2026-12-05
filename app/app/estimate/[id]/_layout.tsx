import { Stack } from 'expo-router';
import { color } from '@/theme/tokens';

export default function EstimateLayout() {
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: color.bg }, headerShadowVisible: false, headerTintColor: color.ink, headerTitleStyle: { fontWeight: '600' }, contentStyle: { backgroundColor: color.bg }, headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="processing" options={{ title: '', headerShown: false }} />
      {/* Like processing: a transient full-screen state that lays out its own top inset, and
          nothing to go back to while the lookups it is reporting on are still running. */}
      <Stack.Screen name="pricing" options={{ title: '', headerShown: false }} />
      <Stack.Screen name="question" options={{ title: 'One quick thing', headerBackVisible: false }} />
      <Stack.Screen name="unusable" options={{ title: '' }} />
      <Stack.Screen name="index" options={{ title: 'Breakdown' }} />
      <Stack.Screen name="edit" options={{ presentation: 'modal', title: 'Edit' }} />
      <Stack.Screen name="preview" options={{ title: 'Customer quote' }} />
      <Stack.Screen name="job" options={{ title: 'Job' }} />
    </Stack>
  );
}
