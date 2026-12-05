export const TRADES = ['general_handyman', 'plumber', 'electrician', 'carpenter', 'painter_decorator', 'tiler'] as const;
export type TradeKey = (typeof TRADES)[number];

export const TRADE_LABEL: Record<TradeKey, string> = {
  general_handyman: 'Handyman',
  plumber: 'Plumber',
  electrician: 'Electrician',
  carpenter: 'Carpenter / joiner',
  painter_decorator: 'Painter & decorator',
  tiler: 'Tiler',
};

export const TRADE_NOUN: Record<TradeKey, string> = {
  general_handyman: 'handymen',
  plumber: 'plumbers',
  electrician: 'electricians',
  carpenter: 'carpenters',
  painter_decorator: 'decorators',
  tiler: 'tilers',
};
