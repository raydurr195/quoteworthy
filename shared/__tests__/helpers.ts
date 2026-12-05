import { applyParse, newEstimate, type Estimate, type UserProfile, vanityFixture, emptyBusiness } from '../src';

export const profile: UserProfile = {
  trade: 'plumber',
  region: 'US',
  currency: 'USD',
  units: 'imperial',
  hourlyRate: 7500,
  defaultMarginPct: 15,
  business: { ...emptyBusiness(), name: 'Dave Plumbing', phone: '07700 900000' },
  onboarded: true,
};

export const NOW = '2026-09-05T10:00:00.000Z';

export function vanityEstimate(overrides: Partial<Estimate> = {}): Estimate {
  const base = newEstimate(profile, [{ role: 'user', text: vanityFixture.transcript, at: NOW, via: 'typed' }], NOW);
  return { ...applyParse(base, vanityFixture.output, {}, NOW), ...overrides };
}
