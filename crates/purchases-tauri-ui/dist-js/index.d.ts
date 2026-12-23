import type { RevenueCatUIPlugin } from './definitions.js';
declare const RevenueCatUI: RevenueCatUIPlugin;
export * from './definitions.js';
export { hasEntitlement } from './checkpoints.js';
export { ExceptionCode, PurchasesTauriException } from './bridge.js';
export type { PluginListenerHandle } from './web-plugin.js';
export { PAYWALL_RESULT } from '@revenuecat/purchases-typescript-internal-esm';
export { RevenueCatUI };
