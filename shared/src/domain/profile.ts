import type { Currency, Region, UnitsSystem } from '../data/regions';
import type { TradeKey } from '../data/trades';

export interface BusinessDetails {
  name: string;
  phone: string;
  email: string;
  address: string;
  footerNote: string;
}

export interface UserProfile {
  trade: TradeKey;
  region: Region;
  currency: Currency;
  units: UnitsSystem;
  /** Minor units per hour. */
  hourlyRate: number;
  defaultMarginPct: number;
  business: BusinessDetails;
  onboarded: boolean;
}

export const emptyBusiness = (): BusinessDetails => ({ name: '', phone: '', email: '', address: '', footerNote: '' });
