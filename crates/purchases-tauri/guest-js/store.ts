// What purchases-tauri adds to purchases-capacitor's API, so that an app never branches on the platform: which store
// this device buys in, and the key for it. A React Native app picks its key by Platform.OS; here the SDK does it.
import type { PurchasesConfiguration, Store } from '@revenuecat/purchases-typescript-internal-esm';

import { getPlatform, PurchasesTauriException, ExceptionCode } from './bridge.js';

/** The stores this plugin buys in: the App Store (iOS), Google Play (Android), RevenueCat Web Billing (elsewhere) */
export type DeviceStore = Extract<Store, 'APP_STORE' | 'PLAY_STORE' | 'RC_BILLING'>;

/** RevenueCat's public SDK keys by store: `appl_…`, `goog_…`, `rcb_…` */
export type ApiKeys = Partial<Record<DeviceStore, string>>;

/**
 * `configure`'s options: purchases-capacitor's (one `apiKey`), or the keys of every store (`apiKeys`), of which the
 * plugin takes the one for the store this device buys in
 */
export type TauriPurchasesConfiguration = Omit<PurchasesConfiguration, 'apiKey'> &
  ({ apiKey: string; apiKeys?: undefined } | { apiKey?: undefined; apiKeys: ApiKeys });

/** Where this device buys: the App Store on iOS, Google Play on Android, Web Billing on desktop and in a browser */
export function getStore(): DeviceStore {
  switch (getPlatform()) {
    case 'ios':
      return 'APP_STORE';
    case 'android':
      return 'PLAY_STORE';
    default:
      return 'RC_BILLING';
  }
}

/** The key for this device's store among `apiKeys`, or null when there is none (the app cannot buy here) */
export function apiKeyFor(apiKeys: ApiKeys): string | null {
  return apiKeys[getStore()] || null;
}

/** `configure`'s options with `apiKeys` resolved to purchases-capacitor's one `apiKey` */
export function resolveConfiguration(configuration: TauriPurchasesConfiguration): PurchasesConfiguration {
  const { apiKeys, ...rest } = configuration;
  if (!apiKeys) {
    return rest as PurchasesConfiguration;
  }
  const apiKey = apiKeyFor(apiKeys);
  if (!apiKey) {
    throw new PurchasesTauriException(
      `No API key for ${getStore()} in apiKeys (this device buys there).`,
      ExceptionCode.Unavailable,
    );
  }
  return { ...rest, apiKey };
}
