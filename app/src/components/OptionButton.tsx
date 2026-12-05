import { Pressable, StyleSheet } from 'react-native';
import { color, radius, space, touch } from '@/theme/tokens';
import { Text } from './Text';

export function OptionButton({ label, onPress, selected, testID }: { label: string; onPress: () => void; selected?: boolean; testID?: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.btn, selected && styles.selected, pressed && styles.pressed]} accessibilityRole="button" testID={testID}>
      <Text variant="body" tone={selected ? 'accent' : 'ink'} style={{ fontWeight: '500' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { minHeight: touch.primary, borderRadius: radius.lg, paddingHorizontal: space.lg, justifyContent: 'center', backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.line },
  selected: { borderColor: color.accent, backgroundColor: color.accentTint },
  pressed: { backgroundColor: color.surfaceAlt },
});
