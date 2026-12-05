export const UNITS = ['each', 'm', 'ft', 'm2', 'sqft', 'box', 'pack', 'litre', 'gallon', 'kg', 'set', 'roll', 'sheet', 'bag', 'tube', 'length'] as const;
export type Unit = (typeof UNITS)[number];

export const UNIT_LABEL: Record<Unit, string> = {
  each: '',
  m: 'm',
  ft: 'ft',
  m2: 'm²',
  sqft: 'sq ft',
  box: 'box',
  pack: 'pack',
  litre: 'L',
  gallon: 'gal',
  kg: 'kg',
  set: 'set',
  roll: 'roll',
  sheet: 'sheet',
  bag: 'bag',
  tube: 'tube',
  length: 'length',
};
