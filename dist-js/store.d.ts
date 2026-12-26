import type { PurchasesConfiguration, Store } from '@revenuecat/purchases-typescript-internal-esm';
/** The stores this plugin buys in: the App Store (iOS), Google Play (Android), RevenueCat Web Billing (elsewhere) */
export type DeviceStore = Extract<Store, 'APP_STORE' | 'PLAY_STORE' | 'RC_BILLING'>;
/** RevenueCat's public SDK keys by store: `appl_…`, `goog_…`, `rcb_…` */
export type ApiKeys = Partial<Record<DeviceStore, string>>;
/**
 * `configure`'s options: purchases-capacitor's (one `apiKey`), or the keys of every store (`apiKeys`), of which the
 * plugin takes the one for the store this device buys in
 */
export type TauriPurchasesConfiguration = Omit<PurchasesConfiguration, 'apiKey'> & ({
    apiKey: string;
    apiKeys?: undefined;
} | {
    apiKey?: undefined;
    apiKeys: ApiKeys;
});
/** Where this device buys: the App Store on iOS, Google Play on Android, Web Billing on desktop and in a browser */
export declare function getStore(): DeviceStore;
/** The key for this device's store among `apiKeys`, or null when there is none (the app cannot buy here) */
export declare function apiKeyFor(apiKeys: ApiKeys): string | null;
/** `configure`'s options with `apiKeys` resolved to purchases-capacitor's one `apiKey` */
export declare function resolveConfiguration(configuration: TauriPurchasesConfiguration): PurchasesConfiguration;
