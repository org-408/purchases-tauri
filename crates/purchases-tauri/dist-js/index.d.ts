import type { PurchasesPlugin } from './definitions.js';
import type { TauriPurchasesConfiguration } from './store.js';
/** purchases-capacitor's API; `configure` also takes the keys of every store (`apiKeys`) */
type TauriPurchasesPlugin = Omit<PurchasesPlugin, 'configure'> & {
    configure(configuration: TauriPurchasesConfiguration): Promise<void>;
};
declare const Purchases: TauriPurchasesPlugin;
export * from './definitions.js';
export { ExceptionCode, PurchasesTauriException } from './bridge.js';
export { apiKeyFor, getStore } from './store.js';
export type { ApiKeys, DeviceStore, TauriPurchasesConfiguration } from './store.js';
export type { TauriPurchasesPlugin };
export { Purchases };
