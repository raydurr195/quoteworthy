import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TRADES, TRADE_LABEL } from '@estimate/shared';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { OptionButton } from '@/components/OptionButton';
import { useProfileStore } from '@/store/profileStore';
import { space } from '@/theme/tokens';

export default function TradeStep() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const trade = useProfileStore((s) => s.profile.trade);
  const setTrade = useProfileStore((s) => s.setTrade);
  return (
    <Screen style={{ paddingTop: insets.top + space.xxl }} testID="onboarding-trade">
      <Text variant="eyebrow" tone="muted">Step 1 of 4</Text>
      <Text variant="title" style={styles.h}>What’s your trade?</Text>
      <Text variant="body" tone="muted" style={styles.p}>This sets the typical rates I compare your pricing against.</Text>
      <View style={styles.list}>
        {TRADES.map((t) => (
          <OptionButton key={t} label={TRADE_LABEL[t]} selected={trade === t} onPress={() => { setTrade(t); router.push('/onboarding/region'); }} testID={`trade-${t}`} />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ h: { marginTop: space.sm }, p: { marginTop: space.sm, marginBottom: space.xl }, list: { gap: space.sm } });
