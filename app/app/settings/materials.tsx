import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { currentPrice, formatMoney, type Currency, type CurrentPrice, type PriceObservation, type Range } from '@estimate/shared';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { StalenessChip } from '@/components/Badges';
import { useLearningStore } from '@/store/learningStore';
import { usePricesStore } from '@/store/pricesStore';
import { color, space } from '@/theme/tokens';

const SOURCE_LABEL: Record<PriceObservation['source'], string> = {
  corrected: 'your price',
  lookup: 'looked up',
  quoted: 'from a quote',
  estimated: 'estimate',
  not_found: 'search found nothing',
};

const DAY_MS = 86_400_000;

function money(r: Range, currency: Currency): string {
  const low = formatMoney(r.low, currency, { minor: true });
  return r.low === r.high ? low : `${low}–${formatMoney(r.high, currency, { minor: true })}`;
}

function age(iso: string, now: Date): string {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / DAY_MS);
  if (days < 1) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 60) return `${days} days ago`;
  return `${Math.round(days / 30)} months ago`;
}

interface PriceRow {
  key: string;
  history: PriceObservation[];
  current: CurrentPrice;
}

export default function Materials() {
  const byKey = usePricesStore((s) => s.byKey);
  const forget = usePricesStore((s) => s.forget);
  const preferences = useLearningStore((s) => s.preferences);
  const forgetPreference = useLearningStore((s) => s.forgetPreference);
  const [expanded, setExpanded] = useState<string | null>(null);
  const now = new Date();

  const rows = useMemo(() => {
    const at = new Date();
    return Object.entries(byKey)
      .map(([key, list]) => ({ key, history: [...list].sort((a, b) => b.observedAt.localeCompare(a.observedAt)), current: currentPrice(list, at) }))
      .filter((r): r is PriceRow => r.current !== null)
      .sort((a, b) => b.current.observation.observedAt.localeCompare(a.current.observation.observedAt));
  }, [byKey]);
  const prefs = Object.values(preferences).sort((a, b) => b.timesUsed - a.timesUsed);

  return (
    <Screen testID="materials-screen">
      <Text variant="body" tone="muted">
        Every price the app sees is kept here. Estimates use the newest one you can trust, and aging or stale prices are looked up again.
      </Text>

      <Text variant="eyebrow" tone="muted" style={styles.section}>Prices</Text>
      {rows.length === 0 && <Text variant="caption" tone="muted">Nothing yet. Prices appear here once they’re looked up, corrected or used on a quote.</Text>}
      {rows.map(({ key, history, current }) => {
        const o = current.observation;
        const open = expanded === key;
        return (
          <Card key={key} style={styles.card} testID={`memory-${key}`}>
            <Pressable onPress={() => setExpanded(open ? null : key)} accessibilityRole="button" accessibilityState={{ expanded: open }} testID={`price-${key}`}>
              <View style={styles.titleRow}>
                <Text variant="label" style={styles.title}>{o.displayName}</Text>
                <StalenessChip staleness={current.staleness} />
              </View>
              <Text variant="caption" tone="muted" style={styles.meta}>
                {money(o.unitPrice, o.currency)} · {SOURCE_LABEL[o.source]}{o.supplier ? ` · ${o.supplier}` : ''} · {age(o.observedAt, now)}
              </Text>
              <Text variant="caption" tone="accent" style={styles.meta}>
                {open ? 'Hide history' : `${history.length} ${history.length === 1 ? 'record' : 'records'}`}
              </Text>
            </Pressable>
            {open && (
              <View style={styles.history}>
                {history.map((h) => (
                  <View key={h.id} style={styles.historyRow}>
                    <Text variant="caption" tone="soft" style={styles.title}>
                      {age(h.observedAt, now)} · {SOURCE_LABEL[h.source]}{h.supplier ? ` · ${h.supplier}` : ''}
                    </Text>
                    <Text variant="caption" tone="soft" numeric>{h.source === 'not_found' ? '—' : money(h.unitPrice, h.currency)}</Text>
                  </View>
                ))}
                <Button
                  kind="ghost"
                  label="Forget this material"
                  onPress={() => {
                    forget(key);
                    setExpanded(null);
                  }}
                  style={{ alignSelf: 'flex-start' }}
                  testID={`forget-${key}`}
                />
              </View>
            )}
          </Card>
        );
      })}

      <Text variant="eyebrow" tone="muted" style={styles.section}>Preferences</Text>
      {prefs.length === 0 && <Text variant="caption" tone="muted">Brands and suppliers you pick will be remembered here.</Text>}
      {prefs.map((p) => (
        <Card key={p.key} style={styles.prefCard}>
          <View style={{ flex: 1 }}>
            <Text variant="label">{p.displayName}</Text>
            <Text variant="caption" tone="muted">{[p.preferredBrand, p.preferredSupplier].filter(Boolean).join(' · ') || 'quantity only'} · used {p.timesUsed}×</Text>
          </View>
          <Button kind="ghost" label="Forget" onPress={() => forgetPreference(p.key)} />
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.xl, marginBottom: space.sm },
  card: { marginBottom: space.sm, paddingVertical: space.md },
  prefCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.sm, paddingVertical: space.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  title: { flexShrink: 1 },
  meta: { marginTop: 2 },
  history: { marginTop: space.md, paddingTop: space.sm, gap: space.xs, borderTopWidth: 1, borderTopColor: color.line },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 24 },
});
