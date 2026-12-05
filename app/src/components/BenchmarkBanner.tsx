import { StyleSheet, View } from 'react-native';
import type { BenchmarkFlag } from '@estimate/shared';
import { color, radius, space } from '@/theme/tokens';
import { Button } from './Button';
import { Text } from './Text';

export function BenchmarkBanner({ flag, onApply, applyLabel }: { flag: BenchmarkFlag; onApply?: () => void; applyLabel?: string }) {
  return (
    <View style={styles.banner} testID={`benchmark-${flag.kind}`}>
      <Text variant="label" tone="warn">Below typical</Text>
      <Text variant="body" tone="soft" style={{ marginTop: 2 }}>{flag.message}</Text>
      {onApply && applyLabel ? <Button kind="secondary" label={applyLabel} onPress={onApply} style={styles.btn} testID={`benchmark-apply-${flag.kind}`} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: color.warnTint, borderRadius: radius.md, padding: space.lg, marginTop: space.lg, gap: 4 },
  btn: { alignSelf: 'flex-start', marginTop: space.sm },
});
