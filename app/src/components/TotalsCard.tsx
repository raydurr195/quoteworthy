import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { formatMoneyRange, type Currency, type Estimate, type Totals } from '@estimate/shared';
import { color, space } from '@/theme/tokens';
import { Card } from './Card';
import { ProvenanceBadge } from './Badges';
import { Text } from './Text';

interface Props {
  estimate: Estimate;
  totals: Totals;
  onToggleCollapse: (single: boolean) => void;
  onEditRate: () => void;
  onEditMargin: () => void;
}

export function TotalsCard({ estimate, totals, onToggleCollapse, onEditRate, onEditMargin }: Props) {
  const cur: Currency = estimate.pricing.currency;
  const single = estimate.pricing.collapseMode === 'single';
  const pct = Math.round(totals.lowConfidenceShare * 100);
  return (
    <Card testID="totals-card">
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text variant="eyebrow" tone="muted">{single ? 'Quote total' : 'Estimated total'}</Text>
          <Text variant="display" numeric testID="total-display">
            {formatMoneyRange(totals.total, cur)}
          </Text>
          {totals.pendingCount > 0 && (
            <Text variant="caption" tone="muted">
              Still pricing {totals.pendingCount} {totals.pendingCount === 1 ? 'item' : 'items'}…
            </Text>
          )}
        </View>
      </View>

      <View style={styles.toggleRow}>
        <Text variant="label" tone="soft">Show as one number</Text>
        <Switch
          value={single}
          onValueChange={onToggleCollapse}
          trackColor={{ true: color.accent, false: color.line }}
          thumbColor="#fff"
          testID="collapse-toggle"
          accessibilityLabel="Show as one number"
        />
      </View>

      <View style={styles.lines}>
        <Line label={`Labour · ${totals.labourHours.low === totals.labourHours.high ? totals.labourHours.low : `${totals.labourHours.low}–${totals.labourHours.high}`} h`} value={formatMoneyRange(totals.labour, cur)} />
        <Pressable onPress={onEditRate} style={styles.sub} testID="edit-rate">
          <Text variant="caption" tone="muted">at {formatMoneyRange({ low: estimate.pricing.hourlyRate.value, high: estimate.pricing.hourlyRate.value }, cur)}/h</Text>
          <ProvenanceBadge provenance={estimate.pricing.hourlyRate.provenance} compact />
          <Text variant="caption" tone="accent">edit</Text>
        </Pressable>
        <Line label="Materials" value={formatMoneyRange(totals.materials, cur)} />
        <Line label="Subtotal" value={formatMoneyRange(totals.subtotal, cur)} muted />
        <Pressable onPress={onEditMargin} testID="edit-margin">
          <Line label={`Margin · ${estimate.pricing.marginPct.value}%`} value={formatMoneyRange(totals.margin, cur)} muted action="edit" />
        </Pressable>
      </View>

      {pct > 0 && (
        <Text variant="caption" tone="lowConf" style={styles.foot} testID="low-confidence-note">
          ≈ {pct}% of materials cost is estimated, not looked up.
        </Text>
      )}
    </Card>
  );
}

function Line({ label, value, muted, action }: { label: string; value: string; muted?: boolean; action?: string }) {
  return (
    <View style={styles.line}>
      <Text variant="body" tone={muted ? 'muted' : 'soft'} style={{ flex: 1 }}>{label}</Text>
      {action && <Text variant="caption" tone="accent" style={{ marginRight: space.sm }}>{action}</Text>}
      <Text variant="body" numeric tone={muted ? 'muted' : 'ink'}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: space.md },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.sm, borderTopWidth: 1, borderBottomWidth: 1, borderColor: color.line, minHeight: 48 },
  lines: { marginTop: space.md, gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', minHeight: 28 },
  sub: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: -4, marginBottom: 4, minHeight: 28 },
  foot: { marginTop: space.md },
});
