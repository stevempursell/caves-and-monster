// Edition & entitlement. The default build is the PREMIUM edition (paid up-front, everything unlocked).
// Set VITE_EDITION=freemium to ship the free-to-try edition with a one-time "Full Connection" unlock.
// In the freemium edition purchases go through `StoreAdapter`; wire a StoreKit plugin into
// `nativeStore` before shipping (see docs/RELEASE.md). Until then the adapter reports the store unavailable.

export type Edition = 'premium' | 'freemium';
export const EDITION: Edition = (import.meta.env.VITE_EDITION as Edition) === 'freemium' ? 'freemium' : 'premium';
export const PRODUCT_ID = 'com.subterranet.fullconnection';
export const FREE_STRATA = 2; // strata playable without the unlock (I and II)

export interface StoreAdapter {
  available(): Promise<boolean>;
  price(): Promise<string | null>;
  purchase(): Promise<boolean>;
  restore(): Promise<boolean>;
}

const unavailable: StoreAdapter = {
  available: async () => false,
  price: async () => null,
  purchase: async () => false,
  restore: async () => false,
};

/** Dev/browser adapter: lets testers simulate the purchase when ?devstore=1 is in the URL. */
const devStore: StoreAdapter = {
  available: async () => true,
  price: async () => '$5.99',
  purchase: async () => true,
  restore: async () => true,
};

export const store: StoreAdapter = typeof location !== 'undefined' && location.search.includes('devstore=1') ? devStore : unavailable;

export function hasFullGame(profileFull: boolean): boolean {
  return EDITION === 'premium' || profileFull;
}
