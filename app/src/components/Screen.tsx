import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, space } from '@/theme/tokens';

interface Props extends PropsWithChildren {
  scroll?: boolean;
  padded?: boolean;
  style?: ViewStyle;
  /** Reserve room for a BottomActionBar. */
  bottomInset?: number;
  testID?: string;
}

export function Screen({ children, scroll = true, padded = true, style, bottomInset = 0, testID }: Props) {
  const insets = useSafeAreaInsets();
  const inner = [padded && styles.padded, { paddingBottom: bottomInset + insets.bottom + space.xl }, style];
  if (!scroll) {
    return (
      <View style={[styles.root, ...inner]} testID={testID}>
        {children}
      </View>
    );
  }
  return (
    <ScrollView style={styles.root} contentContainerStyle={inner} keyboardShouldPersistTaps="handled" testID={testID}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  padded: { paddingHorizontal: space.lg, paddingTop: space.lg },
});
