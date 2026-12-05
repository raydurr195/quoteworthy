import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getDatabase } from '@/db';
import { migrateLegacy } from '@/db/migrateLegacy';
import { color } from '@/theme/tokens';
import { useProfileStore } from '@/store/profileStore';
import { flushSaves, useEstimatesStore } from '@/store/estimatesStore';
import { usePricesStore } from '@/store/pricesStore';

/** Move any pre-database data over once, then load jobs and prices. */
async function loadSavedData(): Promise<void> {
  try {
    await migrateLegacy(await getDatabase());
  } catch (err) {
    console.warn('Could not move saved data into the database:', err);
  }
  await Promise.all([useEstimatesStore.getState().hydrate(), usePricesStore.getState().hydrate()]);
}

export default function RootLayout() {
  const onboarded = useProfileStore((s) => s.profile.onboarded);
  const hydrated = useProfileStore((s) => s.hydrated);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    void loadSavedData();
  }, []);

  // Job saves are debounced; write them before the app is backgrounded or the page goes away.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void flushSaves();
    });
    const onPageHide = () => void flushSaves();
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    if (web) window.addEventListener('pagehide', onPageHide);
    return () => {
      subscription.remove();
      if (web) window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const inOnboarding = segments[0] === 'onboarding';
    if (!onboarded && !inOnboarding) router.replace('/onboarding');
    if (onboarded && inOnboarding) router.replace('/');
  }, [hydrated, onboarded, segments, router]);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: color.bg },
          headerShadowVisible: false,
          headerTintColor: color.ink,
          headerTitleStyle: { fontWeight: '600' },
          contentStyle: { backgroundColor: color.bg },
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Quoteworthy', headerShown: false }} />
        <Stack.Screen name="history" options={{ title: 'Jobs' }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="estimate/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="settings/index" options={{ title: 'Settings' }} />
        <Stack.Screen name="settings/materials" options={{ title: 'Prices' }} />
        <Stack.Screen name="settings/about" options={{ title: 'About' }} />
      </Stack>
    </SafeAreaProvider>
  );
}
