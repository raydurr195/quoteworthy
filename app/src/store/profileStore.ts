import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { REGION_INFO, emptyBusiness, type Region, type TradeKey, type UserProfile } from '@estimate/shared';
import { storage } from './storage';

export const defaultProfile = (): UserProfile => ({
  trade: 'general_handyman',
  region: 'US',
  currency: 'USD',
  units: 'imperial',
  hourlyRate: 7500,
  defaultMarginPct: 15,
  business: emptyBusiness(),
  onboarded: false,
});

interface ProfileState {
  profile: UserProfile;
  hydrated: boolean;
  setTrade: (trade: TradeKey) => void;
  setRegion: (region: Region) => void;
  setRate: (hourlyRate: number) => void;
  setMargin: (pct: number) => void;
  setBusiness: (b: Partial<UserProfile['business']>) => void;
  completeOnboarding: () => void;
  reset: () => void;
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set) => ({
      profile: defaultProfile(),
      hydrated: false,
      setTrade: (trade) => set((s) => ({ profile: { ...s.profile, trade } })),
      setRegion: (region) =>
        set((s) => ({ profile: { ...s.profile, region, currency: REGION_INFO[region].currency, units: REGION_INFO[region].units } })),
      setRate: (hourlyRate) => set((s) => ({ profile: { ...s.profile, hourlyRate } })),
      setMargin: (defaultMarginPct) => set((s) => ({ profile: { ...s.profile, defaultMarginPct } })),
      setBusiness: (b) => set((s) => ({ profile: { ...s.profile, business: { ...s.profile.business, ...b } } })),
      completeOnboarding: () => set((s) => ({ profile: { ...s.profile, onboarded: true } })),
      reset: () => set({ profile: defaultProfile() }),
    }),
    {
      name: 'quoteworthy.profile',
      version: 1,
      storage,
      partialize: (s) => ({ profile: s.profile }),
      onRehydrateStorage: () => (state) => {
        if (state) useProfileStore.setState({ hydrated: true });
      },
    },
  ),
);
