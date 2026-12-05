import { Pressable, StyleSheet, View } from 'react-native';
import {
  UNIT_LABEL, formatHours, formatMoneyRange, formatQuantity, isSoft, mul, point, type Currency, type Estimate, type LabourLine, type MaterialLine, type ScopeItem,
} from '@estimate/shared';
import { color, space, touch } from '@/theme/tokens';
import { ConfidenceDot, ProvenanceBadge } from './Badges';
import { Shimmer } from './Shimmer';
import { Text } from './Text';

const soft = (m: MaterialLine) => isSoft(m.quantity.provenance) || isSoft(m.brand.provenance);

export function LabourRow({ line, estimate, onPress }: { line: LabourLine; estimate: Estimate; onPress: () => void }) {
  const rate = estimate.pricing.hourlyRate.value;
  const cost = mul(line.hours.value, point(rate));
  const assumed = isSoft(line.hours.provenance);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]} testID={`labour-row-${line.id}`} accessibilityRole="button">
      <View style={styles.main}>
        <Text variant="body">{line.description}</Text>
        <View style={styles.metaRow}>
          <Text variant="caption" tone={assumed ? 'assumed' : 'muted'} style={assumed && styles.dashed} testID={`labour-hours-${line.id}`}>
            {formatHours(line.hours.value)}
          </Text>
          <ProvenanceBadge provenance={line.hours.provenance} compact />
        </View>
      </View>
      <Text variant="body" numeric style={styles.amount}>
        {formatMoneyRange(cost, estimate.pricing.currency)}
      </Text>
    </Pressable>
  );
}

export function MaterialRow({ line, currency, onPress }: { line: MaterialLine; currency: Currency; onPress: () => void }) {
  const pending = line.pricingStatus === 'pending' || line.pricingStatus === 'resolving';
  const unit = line.unitPrice?.value ?? line.priceHint;
  const cost = unit ? mul(line.quantity.value, unit) : null;
  const confidence = line.unitPrice?.confidence ?? 'low';
  const low = confidence === 'low';
  const qtyAssumed = isSoft(line.quantity.provenance);
  const title = [line.brand.value, line.name].filter(Boolean).join(' ');
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]} testID={`material-row-${line.id}`} accessibilityRole="button">
      <View style={styles.main}>
        <Text variant="body">{title}</Text>
        <View style={styles.metaRow}>
          <Text variant="caption" tone={qtyAssumed ? 'assumed' : 'muted'} style={qtyAssumed && styles.dashed} testID={`material-qty-${line.id}`}>
            {formatQuantity(line.quantity.value, UNIT_LABEL[line.unit])}
            {unit ? ` × ${formatMoneyRange(unit, currency)}` : ''}
          </Text>
          <ProvenanceBadge provenance={line.quantity.provenance} compact />
          {line.brand.provenance.kind === 'preference' && line.brand.value ? <ProvenanceBadge provenance={line.brand.provenance} compact /> : null}
        </View>
        <View style={styles.metaRow}>
          {pending ? (
            <Text variant="caption" tone="muted">looking up price…</Text>
          ) : (
            <>
              <ConfidenceDot confidence={confidence} source={line.unitPrice?.source} />
              {line.unitPrice?.source.kind === 'lookup' && line.unitPrice.source.sources[0]?.retailer && (
                <Text variant="caption" tone="muted">· {line.unitPrice.source.sources[0].retailer}</Text>
              )}
            </>
          )}
        </View>
      </View>
      <View style={styles.amountCol}>
        {pending && !cost ? (
          <Shimmer />
        ) : (
          <Text variant="body" numeric tone={low ? 'lowConf' : 'ink'} style={[styles.amount, low && styles.dotted]} testID={`material-amount-${line.id}`}>
            {low ? '≈ ' : ''}
            {cost ? formatMoneyRange(cost, currency) : '—'}
          </Text>
        )}
        {pending && cost ? <Shimmer width={40} height={6} /> : null}
      </View>
    </Pressable>
  );
}

export function ScopeRow({ item, onPress }: { item: ScopeItem; onPress: () => void }) {
  const assumed = isSoft(item.description.provenance);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, styles.scopeRow, pressed && styles.pressed]} testID={`scope-row-${item.id}`} accessibilityRole="button">
      <Text variant="body" tone={item.includeInQuote ? 'ink' : 'muted'} style={[styles.main, !item.includeInQuote && styles.struck]}>
        {item.description.value}
      </Text>
      {assumed ? <ProvenanceBadge provenance={item.description.provenance} /> : null}
    </Pressable>
  );
}

export function SectionHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <Text variant="eyebrow" tone="muted">{title}</Text>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: space.md, minHeight: touch.min, borderBottomWidth: 1, borderBottomColor: color.line },
  scopeRow: { alignItems: 'center' },
  pressed: { backgroundColor: color.surfaceAlt },
  main: { flex: 1, gap: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  amountCol: { alignItems: 'flex-end', gap: 6, minWidth: 96 },
  amount: { textAlign: 'right' },
  dashed: { textDecorationLine: 'underline', textDecorationStyle: 'dashed', textDecorationColor: color.assumed },
  dotted: { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: color.lowConf },
  struck: { textDecorationLine: 'line-through' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space.xl, marginBottom: space.xs, minHeight: 32 },
});
