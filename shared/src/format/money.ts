import type { Range } from '../domain/range';
import { isPoint } from '../domain/range';
import { CURRENCY_SYMBOL, type Currency } from '../data/regions';

export interface MoneyFormatOptions {
  /** Show pence/cents. Default: only when the value is under 100 major units. */
  minor?: boolean;
}

export function formatMoney(minorUnits: number, currency: Currency, opts: MoneyFormatOptions = {}): string {
  const sym = CURRENCY_SYMBOL[currency];
  const major = minorUnits / 100;
  const showMinor = opts.minor ?? (Math.abs(major) < 100 && Math.round(minorUnits) % 100 !== 0);
  const neg = major < 0 ? '-' : '';
  const abs = Math.abs(major);
  const body = showMinor
    ? abs.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    : Math.round(abs).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg}${sym}${body}`;
}

export function formatMoneyRange(r: Range, currency: Currency, opts: MoneyFormatOptions = {}): string {
  if (isPoint(r)) return formatMoney(r.low, currency, opts);
  return `${formatMoney(r.low, currency, opts)}–${formatMoney(r.high, currency, opts)}`;
}

/** Parse "45", "45.50", "$45" into minor units; null if not a number. */
export function parseMoney(text: string): number | null {
  const cleaned = text.replace(/[^0-9.\-]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
