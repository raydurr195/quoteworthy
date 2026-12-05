import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { color, touch } from '@/theme/tokens';
import { Text } from './Text';

export function RecordButton({ listening, onPress, disabled }: { listening: boolean; onPress: () => void; disabled?: boolean }) {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!listening) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.18, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [listening, pulse]);
  return (
    <View style={styles.wrap}>
      <Animated.View style={[styles.halo, { transform: [{ scale: pulse }], opacity: listening ? 0.35 : 0 }]} />
      <Pressable
        onPress={onPress}
        disabled={disabled}
        style={({ pressed }) => [styles.btn, listening && styles.listening, pressed && { opacity: 0.9 }, disabled && { opacity: 0.4 }]}
        accessibilityRole="button"
        accessibilityLabel={listening ? 'Stop recording' : 'Record job description'}
        testID="record-button"
      >
        {listening ? <View style={styles.stopSquare} /> : <View style={styles.mic} />}
      </Pressable>
      <Text variant="caption" tone="muted" style={{ marginTop: 10 }}>
        {listening ? 'Tap when you’re done' : 'Tap and describe the job'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  halo: { position: 'absolute', top: 0, width: touch.record, height: touch.record, borderRadius: touch.record / 2, backgroundColor: color.record },
  btn: { width: touch.record, height: touch.record, borderRadius: touch.record / 2, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center' },
  listening: { backgroundColor: color.record },
  mic: { width: 22, height: 34, borderRadius: 11, backgroundColor: '#fff' },
  stopSquare: { width: 28, height: 28, borderRadius: 6, backgroundColor: '#fff' },
});
