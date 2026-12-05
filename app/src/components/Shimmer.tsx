import { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { color, radius } from '@/theme/tokens';

export function Shimmer({ width = 72, height = 18 }: { width?: number; height?: number }) {
  const opacity = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[styles.bar, { width, height, opacity }]} testID="shimmer" />;
}

const styles = StyleSheet.create({ bar: { backgroundColor: color.lowConfTint, borderRadius: radius.sm } });
