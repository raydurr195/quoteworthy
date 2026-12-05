import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { REGIONS, REGION_INFO } from '@estimate/shared';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { OptionButton } from '@/components/OptionButton';
import { useProfileStore } from '@/store/profileStore';
import { space } from '@/theme/tokens';

export default function RegionStep() {
  const router = useRouter();
  const region = useProfileStore((s) => s.profile.region);
  const setRegion = useProfileStore((s) => s.setRegion);
  return (
    <Screen testID="onboarding-region">
      <Text variant="eyebrow" tone="muted">Step 2 of 4</Text>
      <Text variant="title" style={styles.h}>Where do you work?</Text>
      <Text variant="body" tone="muted" style={styles.p}>Sets your currency and which suppliers I check for prices.</Text>
      <View style={styles.list}>
        {REGIONS.map((r) => (
          <OptionButton key={r} label={`${REGION_INFO[r].label} · ${REGION_INFO[r].currency}`} selected={region === r} onPress={() => { setRegion(r); router.push('/onboarding/rate'); }} testID={`region-${r}`} />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ h: { marginTop: space.sm }, p: { marginTop: space.sm, marginBottom: space.xl }, list: { gap: space.sm } });
