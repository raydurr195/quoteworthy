import { Platform, type TextStyle } from 'react-native';

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 20, pill: 999 } as const;

export const color = {
  bg: '#F7F5F0',
  surface: '#FFFFFF',
  surfaceAlt: '#F1EEE7',
  ink: '#1B1F24',
  inkSoft: '#3D434B',
  muted: '#6B7280',
  line: '#E6E2DA',
  accent: '#2F6F5E',
  accentInk: '#FFFFFF',
  accentTint: '#E3F0EB',
  assumed: '#B7791F',
  assumedTint: '#FCF3E1',
  lowConf: '#5B6B8C',
  lowConfTint: '#EAEDF4',
  medConf: '#8A7F3D',
  highConf: '#2F6F5E',
  warn: '#B45309',
  warnTint: '#FBEDE3',
  danger: '#B42318',
  dangerTint: '#FBEAEA',
  record: '#C2410C',
} as const;

const tabular: TextStyle = Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as unknown as TextStyle) : { fontVariant: ['tabular-nums'] };

export const type = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '600', letterSpacing: -0.5 } as TextStyle,
  title: { fontSize: 24, lineHeight: 30, fontWeight: '600', letterSpacing: -0.3 } as TextStyle,
  heading: { fontSize: 19, lineHeight: 24, fontWeight: '600' } as TextStyle,
  body: { fontSize: 17, lineHeight: 24 } as TextStyle,
  label: { fontSize: 15, lineHeight: 20, fontWeight: '500' } as TextStyle,
  caption: { fontSize: 13, lineHeight: 18 } as TextStyle,
  eyebrow: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' } as TextStyle,
  numeric: tabular,
} as const;

export const touch = { min: 48, primary: 56, record: 88 } as const;

export const shadow = Platform.select({
  web: { boxShadow: '0 1px 2px rgba(27,31,36,0.06), 0 6px 20px rgba(27,31,36,0.06)' } as object,
  default: { shadowColor: '#1B1F24', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
}) as object;
