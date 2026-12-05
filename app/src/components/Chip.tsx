import { Pressable, StyleSheet } from 'react-native';
import { color, radius, space, touch } from '@/theme/tokens';
import { Text } from './Text';

/** Small selectable pill for filters and one-tap choices. */
export function Chip({ label, selected, onPress, testID }: { label: string; selected?: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      testID={testID}
      style={({ pressed }) => [styles.chip, selected && styles.selected, pressed && styles.pressed]}
    >
      <Text variant="label" tone={selected ? 'accent' : 'soft'}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: touch.min, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface, justifyContent: 'center' },
  selected: { borderColor: color.accent, backgroundColor: color.accentTint },
  pressed: { backgroundColor: color.surfaceAlt },
});
