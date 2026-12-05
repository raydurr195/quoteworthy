import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { color, radius, shadow, space } from '@/theme/tokens';

export function Card({ children, style, testID }: PropsWithChildren<{ style?: ViewStyle; testID?: string }>) {
  return (
    <View style={[styles.card, style]} testID={testID}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: color.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: color.line, ...shadow },
});
