import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet } from 'react-native';
import { color, radius } from '@/theme/tokens';
import { Text } from './Text';

/**
 * The mark, flipping on its horizontal axis while something is running.
 *
 * It is a filled tile rather than a bare letter on purpose: a letterform rotating on Y vanishes
 * edge-on twice per turn, whereas a tile reads as a card turning over. `perspective` has to sit
 * in the same transform array or `rotateY` renders as a flat horizontal squash.
 *
 * Decorative only — the screen states its progress in text, so this is hidden from screen readers
 * and holds still when the system asks for reduced motion.
 */
export function FlipBadge({ label = 'Q', size = 76, durationMs = 2400 }: { label?: string; size?: number; durationMs?: number }) {
  const spin = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (alive) setReduceMotion(on);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    // Easing across the whole turn gives a flip-settle-flip rhythm rather than a constant spin.
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: durationMs, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
    );
    loop.start();
    return () => {
      loop.stop();
      spin.setValue(0);
    };
  }, [reduceMotion, durationMs, spin]);

  const rotateY = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="flip-badge"
      style={[
        styles.tile,
        { width: size, height: size, borderRadius: radius.lg },
        reduceMotion ? null : { transform: [{ perspective: 800 }, { rotateY }] },
      ]}
    >
      <Text variant="display" tone="inverse">{label}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', backgroundColor: color.accent },
});
