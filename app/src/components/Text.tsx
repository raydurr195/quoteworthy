import { Text as RNText, StyleSheet, type TextProps } from 'react-native';
import { color, type } from '@/theme/tokens';

type Variant = keyof typeof type;
interface Props extends TextProps {
  variant?: Variant;
  tone?: 'ink' | 'soft' | 'muted' | 'accent' | 'assumed' | 'lowConf' | 'warn' | 'danger' | 'inverse';
  numeric?: boolean;
}

const tones = {
  ink: color.ink,
  soft: color.inkSoft,
  muted: color.muted,
  accent: color.accent,
  assumed: color.assumed,
  lowConf: color.lowConf,
  warn: color.warn,
  danger: color.danger,
  inverse: '#FFFFFF',
};

export function Text({ variant = 'body', tone = 'ink', numeric, style, ...rest }: Props) {
  return <RNText {...rest} style={[styles.base, type[variant], { color: tones[tone] }, numeric && type.numeric, style]} />;
}

const styles = StyleSheet.create({ base: { color: color.ink } });
