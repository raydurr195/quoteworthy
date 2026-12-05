import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps, type ViewStyle } from 'react-native';
import { color, radius, space, touch } from '@/theme/tokens';
import { Text } from './Text';

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  label: string;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
}

export function Button({ label, kind = 'primary', size = 'md', loading, icon, style, disabled, ...rest }: Props) {
  const isDisabled = disabled || loading;
  const textTone = kind === 'primary' ? 'inverse' : kind === 'danger' ? 'danger' : kind === 'ghost' ? 'accent' : 'ink';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      {...rest}
      style={({ pressed }) => [
        styles.base,
        styles[kind],
        size === 'lg' && styles.lg,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={kind === 'primary' ? '#fff' : color.accent} />
      ) : (
        <View style={styles.row}>
          {icon}
          <Text variant="label" tone={textTone} style={size === 'lg' && styles.lgText}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: touch.min, borderRadius: radius.md, paddingHorizontal: space.lg, alignItems: 'center', justifyContent: 'center' },
  lg: { minHeight: touch.primary, borderRadius: radius.lg },
  lgText: { fontSize: 17 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  primary: { backgroundColor: color.accent },
  secondary: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
  ghost: { backgroundColor: 'transparent' },
  danger: { backgroundColor: color.dangerTint },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.45 },
});
