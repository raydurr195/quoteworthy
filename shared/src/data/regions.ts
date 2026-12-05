export const REGIONS = ['US'] as const;
export type Region = (typeof REGIONS)[number];

export const CURRENCIES = ['USD'] as const;
export type Currency = (typeof CURRENCIES)[number];

export type UnitsSystem = 'metric' | 'imperial';

export interface RegionInfo {
  key: Region;
  label: string;
  currency: Currency;
  units: UnitsSystem;
  countryCode: string;
  /** Sub-national area passed to web search so prices are local. */
  searchRegion: string;
  locale: string;
  taxLabel: string;
}

export const REGION_INFO: Record<Region, RegionInfo> = {
  US: { key: 'US', label: 'California', currency: 'USD', units: 'imperial', countryCode: 'US', searchRegion: 'California', locale: 'en-US', taxLabel: 'sales tax' },
};

export const CURRENCY_SYMBOL: Record<Currency, string> = {
  USD: '$',
};
