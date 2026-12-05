import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Assumption } from '@estimate/shared';
import { color, radius, space } from '@/theme/tokens';
import { Text } from './Text';

export function AssumptionsStrip({ assumptions, onPress }: { assumptions: Assumption[]; onPress: (a: Assumption) => void }) {
  const [open, setOpen] = useState(false);
  if (assumptions.length === 0) return null;
  return (
    <View style={styles.wrap} testID="assumptions-strip">
      <Pressable onPress={() => setOpen((o) => !o)} style={styles.head} testID="assumptions-toggle" accessibilityRole="button">
        <View style={styles.dot} />
        <Text variant="label" tone="assumed" style={{ flex: 1 }}>
          {assumptions.length} thing{assumptions.length === 1 ? '' : 's'} I assumed
        </Text>
        <Text variant="caption" tone="assumed">{open ? 'hide' : 'review'}</Text>
      </Pressable>
      {open &&
        assumptions.map((a, i) => (
          <Pressable key={`${a.label}-${i}`} onPress={() => onPress(a)} style={styles.item} testID={`assumption-${i}`}>
            <Text variant="label">{a.label}</Text>
            <Text variant="caption" tone="muted">{a.rationale}</Text>
          </Pressable>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: color.assumedTint, borderRadius: radius.md, marginTop: space.lg, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, minHeight: 48 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.assumed },
  item: { paddingHorizontal: space.md, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: 'rgba(183,121,31,0.15)', minHeight: 48, justifyContent: 'center' },
});
