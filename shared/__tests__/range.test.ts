import { add, collapse, isPoint, mul, point, range, roundRange, spread, sum } from '../src';

describe('range', () => {
  it('adds and multiplies bounds', () => {
    expect(add({ low: 1, high: 2 }, { low: 3, high: 5 })).toEqual({ low: 4, high: 7 });
    expect(mul({ low: 2, high: 3 }, { low: 10, high: 20 })).toEqual({ low: 20, high: 60 });
    expect(sum([{ low: 1, high: 1 }, { low: 2, high: 4 }])).toEqual({ low: 3, high: 5 });
  });
  it('detects points and normalises inverted input', () => {
    expect(isPoint(point(3))).toBe(true);
    expect(range(5, 2)).toEqual({ low: 2, high: 5 });
  });
  it('collapses with every strategy', () => {
    const r = { low: 200, high: 300 };
    expect(collapse(r, 'midpoint')).toBe(250);
    expect(collapse(r, 'low')).toBe(200);
    expect(collapse(r, 'high')).toBe(300);
    expect(collapse(r, { fixed: 275 })).toBe(275);
  });
  it('rounds to a step and reports spread', () => {
    expect(roundRange({ low: 1234, high: 5678 }, 500)).toEqual({ low: 1000, high: 5500 });
    expect(roundRange({ low: 1234, high: 5678 }, 0)).toEqual({ low: 1234, high: 5678 });
    expect(spread({ low: 2, high: 3 })).toBeCloseTo(0.4);
    expect(spread(point(0))).toBe(0);
  });
});
