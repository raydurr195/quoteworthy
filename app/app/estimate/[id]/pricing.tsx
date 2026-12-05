import { useEffect, useMemo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatMoneyRange } from '@estimate/shared';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { FlipBadge } from '@/components/FlipBadge';
import { selectEstimate, useEstimatesStore } from '@/store/estimatesStore';
import { useProfileStore } from '@/store/profileStore';
import { selectQueued, usePricingProgressStore } from '@/store/pricingProgressStore';
import { pricingProgress } from '@/pipeline/pricingProgress';
import { startPricing } from '@/pipeline/pricing';
import { color, radius, space } from '@/theme/tokens';

/**
 * Shown while tier-2 web lookups run, between the parse and the breakdown.
 *
 * It exists because the breakdown used to appear immediately with every line showing the LLM's
 * rough `priceHint`, which made guesses look like settled prices and left the quote button live
 * over a total that was still moving. Lookups are queued biggest-money first, so the list firms
 * up from the top and the number that matters most is right early.
 */
export default function Pricing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const e = useEstimatesStore(selectEstimate(id));
  const profile = useProfileStore((s) => s.profile);
  const queued = usePricingProgressStore(selectQueued(id));

  useEffect(() => {
    if (e && e.status === 'pricing' && e.materials.some((m) => m.pricingStatus === 'pending')) void startPricing(e.id, profile.region);
  }, [e?.id, e?.status, e?.parseVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every other status belongs to the breakdown, which handles the rest of the flow.
  useEffect(() => {
    if (e && e.status !== 'pricing') router.replace(`/estimate/${id}`);
  }, [e?.status, id, router]); // eslint-disable-line react-hooks/exhaustive-deps

  const progress = useMemo(() => (e ? pricingProgress(e, queued) : null), [e, queued]);
  if (!e || !progress) return null;
  const currency = e.pricing.currency;

  return (
    <Screen scroll style={{ paddingTop: insets.top + space.xl }} testID="pricing-screen">
      <View style={styles.header}>
        <FlipBadge />
        <Text variant="heading" style={{ marginTop: space.lg }}>Fetching prices</Text>
        <Text variant="caption" tone="muted" numeric testID="pricing-count">
          {progress.total ? `${progress.done} of ${progress.total}` : 'Checking what needs a price'}
        </Text>
        <View style={styles.track} accessibilityRole="progressbar">
          <View style={[styles.fill, { width: `${Math.round(progress.fraction * 100)}%` }]} testID="pricing-bar" />
        </View>
      </View>

      <View style={styles.list}>
        {progress.rows.map((r) => (
          <View key={r.id} style={styles.row} testID={`pricing-row-${r.id}`}>
            <View style={styles.marker}>
              {r.state === 'done' ? (
                <View style={[styles.dot, r.estimated ? styles.dotEstimated : styles.dotDone]} />
              ) : r.state === 'active' ? (
                <ActivityIndicator size="small" color={color.accent} />
              ) : (
                <View style={styles.dotTodo} />
              )}
            </View>
            <Text variant="body" tone={r.state === 'todo' ? 'muted' : 'ink'} style={styles.name} numberOfLines={1}>
              {r.name}
            </Text>
            <Text variant="caption" tone={r.state === 'done' && !r.estimated ? 'ink' : 'muted'} numeric>
              {r.state === 'done'
                ? r.unitPrice
                  ? formatMoneyRange(r.unitPrice.value, currency)
                  : 'no price found'
                : r.state === 'active'
                  ? 'searching…'
                  : ''}
            </Text>
          </View>
        ))}
      </View>

      <View style={{ flex: 1 }} />
      <Button
        kind="ghost"
        label="Show breakdown anyway"
        onPress={() => router.replace(`/estimate/${id}`)}
        testID="pricing-skip"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: space.xs },
  track: { width: '100%', height: 6, marginTop: space.lg, borderRadius: radius.pill, backgroundColor: color.line, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: color.accent },
  list: { marginTop: space.xxl, gap: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 28 },
  marker: { width: 20, alignItems: 'center' },
  name: { flex: 1 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  dotDone: { backgroundColor: color.accent },
  dotEstimated: { backgroundColor: color.lowConf },
  dotTodo: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: color.line },
});
