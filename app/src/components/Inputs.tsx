import { Pressable, StyleSheet, Switch, TextInput, View, type TextInputProps } from 'react-native';
import type { Range } from '@estimate/shared';
import { color, radius, space, touch } from '@/theme/tokens';
import { Text } from './Text';

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text variant="label" tone="soft">{label}</Text>
      {children}
      {hint ? <Text variant="caption" tone="muted">{hint}</Text> : null}
    </View>
  );
}

export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor={color.muted} {...props} style={[styles.input, props.multiline && styles.multiline, props.style]} />;
}

/** Chips for quick values (hours, quantities). */
export function QuickChips({ values, onPick, format = (v) => `${v}` }: { values: number[]; onPick: (v: number) => void; format?: (v: number) => string }) {
  return (
    <View style={styles.chips}>
      {values.map((v) => (
        <Pressable key={v} onPress={() => onPick(v)} style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]} testID={`chip-${v}`}>
          <Text variant="label">{format(v)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

interface RangeProps {
  value: Range;
  onChange: (r: Range) => void;
  step?: number;
  min?: number;
  format?: (n: number) => string;
  parse?: (s: string) => number | null;
  testID?: string;
}

/** Low/high stepper with a "single value" switch. */
export function RangeStepper({ value, onChange, step = 1, min = 0, format = (n) => `${n}`, parse = (s) => (s.trim() === '' ? null : Number(s)), testID = 'range' }: RangeProps) {
  const single = value.low === value.high;
  const clamp = (n: number) => Math.max(min, Math.round(n / step) * step);
  const setLow = (n: number) => onChange({ low: clamp(n), high: single ? clamp(n) : Math.max(clamp(n), value.high) });
  const setHigh = (n: number) => onChange({ low: Math.min(value.low, clamp(n)), high: clamp(n) });
  return (
    <View style={{ gap: space.sm }}>
      <View style={styles.rangeRow}>
        <Stepper label={single ? 'Value' : 'Low'} value={value.low} onChange={setLow} step={step} format={format} parse={parse} testID={`${testID}-low`} />
        {!single && <Stepper label="High" value={value.high} onChange={setHigh} step={step} format={format} parse={parse} testID={`${testID}-high`} />}
      </View>
      <View style={styles.switchRow}>
        <Text variant="label" tone="soft">Give a range</Text>
        <Switch
          value={!single}
          onValueChange={(on) => (on ? onChange({ low: value.low, high: clamp(value.low + step * 2) }) : onChange({ low: value.low, high: value.low }))}
          trackColor={{ true: color.accent, false: color.line }}
          thumbColor="#fff"
          testID={`${testID}-range-switch`}
        />
      </View>
    </View>
  );
}

function Stepper({ label, value, onChange, step, format, parse, testID }: { label: string; value: number; onChange: (n: number) => void; step: number; format: (n: number) => string; parse: (s: string) => number | null; testID: string }) {
  return (
    <View style={styles.stepper}>
      <Text variant="caption" tone="muted">{label}</Text>
      <View style={styles.stepRow}>
        <Pressable onPress={() => onChange(value - step)} style={styles.stepBtn} testID={`${testID}-dec`} accessibilityLabel={`Decrease ${label}`}>
          <Text variant="title" tone="accent">−</Text>
        </Pressable>
        <TextInput
          value={format(value)}
          onChangeText={(t) => {
            const n = parse(t);
            if (n !== null && Number.isFinite(n)) onChange(n);
          }}
          keyboardType="decimal-pad"
          style={styles.stepInput}
          selectTextOnFocus
          testID={`${testID}-input`}
        />
        <Pressable onPress={() => onChange(value + step)} style={styles.stepBtn} testID={`${testID}-inc`} accessibilityLabel={`Increase ${label}`}>
          <Text variant="title" tone="accent">+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm, marginBottom: space.lg },
  input: { minHeight: touch.primary, borderRadius: radius.md, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface, paddingHorizontal: space.lg, fontSize: 17, color: color.ink },
  multiline: { minHeight: 120, paddingTop: space.md, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { minHeight: touch.min, paddingHorizontal: space.lg, borderRadius: radius.pill, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, justifyContent: 'center' },
  chipPressed: { backgroundColor: color.accentTint, borderColor: color.accent },
  rangeRow: { flexDirection: 'row', gap: space.md },
  stepper: { flex: 1, gap: 4 },
  stepRow: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface, overflow: 'hidden' },
  stepBtn: { width: touch.primary, height: touch.primary, alignItems: 'center', justifyContent: 'center' },
  stepInput: { flex: 1, textAlign: 'center', fontSize: 20, fontWeight: '600', color: color.ink, minHeight: touch.primary },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
});
