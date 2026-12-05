import { useEffect, useRef, type PropsWithChildren } from 'react';
import { Animated } from 'react-native';

/** Fade-and-rise on mount, staggered by index so lists assemble themselves. */
export function Reveal({ index = 0, children }: PropsWithChildren<{ index?: number }>) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 320, delay: Math.min(index, 12) * 60, useNativeDriver: true }).start();
  }, [v, index]);
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY: Animated.multiply(Animated.subtract(1, v), 10) }] }}>
      {children}
    </Animated.View>
  );
}
