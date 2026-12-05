import type { Range } from '../domain/range';
import { isPoint } from '../domain/range';

const one = (h: number): string => (Number.isInteger(h) ? `${h}` : `${Math.round(h * 4) / 4}`);

export function formatHours(r: Range): string {
  if (isPoint(r)) return `${one(r.low)} h`;
  return `${one(r.low)}–${one(r.high)} h`;
}

export function formatQuantity(r: Range, unitLabel: string): string {
  const body = isPoint(r) ? one(r.low) : `${one(r.low)}–${one(r.high)}`;
  return unitLabel ? `${body} ${unitLabel}` : body;
}
