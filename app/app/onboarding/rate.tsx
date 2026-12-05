import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CURRENCY_SYMBOL, formatMoneyRange, parseMoney, rateBenchmark } from '@estimate/shared';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Field, Input, QuickChips } from '@/components/Inputs';
import { useProfileStore } from '@/store/profileStore';
import { space } from '@/theme/tokens';

export default function RateStep() {
  const router = useRouter();
  const profile = useProfileStore((s) => s.profile);
  const setRate = useProfileStore((s) => s.setRate);
  const setMargin = useProfileStore((s) => s.setMargin);
  const [rate, setRateText] = useState(profile.onboarded ? String(profile.hourlyRate / 100) : '');
  const [margin, setMarginText] = useState(String(profile.defaultMarginPct));
  const bench = rateBenchmark(profile.trade, profile.region);
  const sym = CURRENCY_SYMBOL[profile.currency];
  const rateMinor = parseMoney(rate);
  const marginPct = Number(margin);
  const valid = rateMinor !== null && rateMinor > 0 && Number.isFinite(marginPct) && marginPct >= 0 && marginPct < 100;

  return (
    <Screen testID="onboarding-rate">
      <Text variant="eyebrow" tone="muted">Step 3 of 4</Text>
      <Text variant="title" style={styles.h}>Your hourly rate</Text>
      <Text variant="body" tone="muted" style={styles.p}>
        {bench ? `Typical for your trade here: ${formatMoneyRange({ low: bench.low, high: bench.high }, profile.currency)} an hour.` : 'You can change this any time.'}
      </Text>
      <Field label={`Rate per hour (${sym})`}>
        <Input value={rate} onChangeText={setRateText} keyboardType="decimal-pad" placeholder={bench ? String(bench.typical / 100) : '45'} autoFocus testID="rate-input" />
        {bench && <QuickChips values={[bench.low, bench.typical, bench.high]} format={(v) => `${sym}${v / 100}`} onPick={(v) => setRateText(String(v / 100))} />}
      </Field>
      <Field label="Margin on the whole job (%)" hint="Added on top of labour and materials. Never shown to the customer.">
        <Input value={margin} onChangeText={setMarginText} keyboardType="number-pad" testID="margin-input" />
        <QuickChips values={[0, 10, 15, 20, 25]} format={(v) => `${v}%`} onPick={(v) => setMarginText(String(v))} />
      </Field>
      <View style={{ marginTop: space.lg }}>
        <Button label="Continue" size="lg" disabled={!valid} onPress={() => { setRate(rateMinor!); setMargin(marginPct); router.push('/onboarding/business'); }} testID="rate-continue" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ h: { marginTop: space.sm }, p: { marginTop: space.sm, marginBottom: space.xl } });
