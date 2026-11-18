// purchases-capacitor: src/index.ts
//
// Capacitor's registerPlugin becomes the plugin's Tauri commands (createNativePlugin), and its callbacks
// (addCustomerInfoUpdateListener, setLogHandler) Tauri channels. Rejections are filled in to PurchasesError, as
// purchases-capacitor does.
//
// Off iOS and Android (a PC's webview, a plain browser) it answers as react-native-purchases' "browser mode": the
// browser module (browser.ts) buys with RevenueCat's Web Billing through purchases-js-hybrid-mappings. Only with
// setMockWebResults turned on does purchases-capacitor's web stand-in (web.ts) answer instead, for UI tests.
import { Channel } from '@tauri-apps/api/core';
import { normalizePurchasesError } from '@revenuecat/purchases-typescript-internal-esm';
import type {
  CustomerInfo,
  CustomerInfoUpdateListener,
  LOG_LEVEL,
  LogHandler,
} from '@revenuecat/purchases-typescript-internal-esm';

import { getPlatform, invokeCommand } from './bridge.js';
import { COMMANDS } from './commands.js';
import type { PurchasesPlugin, TrackCustomPaywallImpressionOptions } from './definitions.js';
import { resolveConfiguration } from './store.js';
import type { TauriPurchasesConfiguration } from './store.js';
import { PurchasesWeb } from './web.js';

const PLUGIN = 'purchases-tauri';

type NativeTrackCustomPaywallImpressionOptions = Omit<TrackCustomPaywallImpressionOptions, 'offering'> & {
  presentedOfferingContext?: unknown;
};

type Methods = Record<string, (...args: unknown[]) => unknown>;

/** The one method whose "nothing" is null (PurchasesOffering | null); Tauri's null is undefined for the others */
const RESOLVES_NULL = new Set<string>(['getCurrentOfferingForPlacement']);

function createNativePlugin(): PurchasesPlugin {
  const plugin: Methods = {};
  for (const [method, command] of Object.entries(COMMANDS)) {
    plugin[method] = async (options?: unknown) => {
      const result = await invokeCommand(PLUGIN, command, options);
      return result === null && !RESOLVES_NULL.has(method) ? undefined : result;
    };
  }
  // Capacitor keeps these calls alive and calls back on them; here the plugin sends on a channel
  plugin.addCustomerInfoUpdateListener = async (listener: unknown) => {
    const handler = new Channel<CustomerInfo>();
    handler.onmessage = (customerInfo) => (listener as CustomerInfoUpdateListener)(customerInfo);
    const { callbackId } = await invokeCommand<{ callbackId: string }>(PLUGIN, COMMANDS.addCustomerInfoUpdateListener, {
      handler,
    });
    return callbackId;
  };
  plugin.setLogHandler = async (logHandler: unknown) => {
    const handler = new Channel<{ logLevel: LOG_LEVEL; message: string }>();
    handler.onmessage = (log) => (logHandler as LogHandler)(log.logLevel, log.message);
    await invokeCommand(PLUGIN, COMMANDS.setLogHandler, { handler });
  };
  return plugin as unknown as PurchasesPlugin;
}

let native: PurchasesPlugin | undefined;
let web: PurchasesWeb | undefined;
let browser: Promise<PurchasesPlugin> | undefined;
let mockWebResults = false;

/**
 * The native plugin on iOS and Android. Elsewhere the browser module (react-native-purchases' shouldUseBrowserMode),
 * loaded on first use so that purchases-js stays out of an app's main bundle; or the stand-in while mocking
 */
async function implementation(): Promise<Methods> {
  if (getPlatform() !== 'web') {
    return (native ??= createNativePlugin()) as unknown as Methods;
  }
  if (mockWebResults) {
    return (web ??= new PurchasesWeb()) as unknown as Methods;
  }
  browser ??= import('./browser.js').then(({ PurchasesBrowser }) => new PurchasesBrowser());
  return (await browser) as unknown as Methods;
}

/** setMockWebResults off iOS and Android: switches between the browser module and the stand-in */
function setMockWebResults(options: { shouldMockWebResults: boolean }): Promise<void> {
  mockWebResults = options.shouldMockWebResults;
  return (web ??= new PurchasesWeb()).setMockWebResults(options);
}

function normalizeRejection(result: unknown): unknown {
  if (!(result instanceof Promise)) {
    return result;
  }
  return result.then(undefined, (error: unknown) => {
    throw normalizePurchasesError(error);
  });
}

function normalizeRedemptionError(result: unknown): unknown {
  if (!(result instanceof Promise)) {
    return result;
  }
  return result.then((redemption: { error?: unknown } | undefined) => {
    normalizePurchasesError(redemption?.error);
    return redemption;
  });
}

function getNativeTrackCustomPaywallImpressionOptions(
  options?: TrackCustomPaywallImpressionOptions,
): NativeTrackCustomPaywallImpressionOptions {
  const offering = options?.offering;
  const nativeOptions: NativeTrackCustomPaywallImpressionOptions = {};

  if (options?.paywallId != null) {
    nativeOptions.paywallId = options.paywallId;
  }

  if (offering != null) {
    nativeOptions.offeringId = offering.identifier;
    const presentedOfferingContext = offering.availablePackages[0]?.presentedOfferingContext;
    if (presentedOfferingContext != null) {
      nativeOptions.presentedOfferingContext = presentedOfferingContext;
    }
  } else if (options?.offeringId != null) {
    nativeOptions.offeringId = options.offeringId;
  }

  return nativeOptions;
}

function toNativeArgs(prop: string, args: unknown[]): unknown[] {
  if (prop === 'configure') {
    // purchases-tauri's addition: the keys of every store, of which this device's is taken (store.ts)
    return [resolveConfiguration(args[0] as TauriPurchasesConfiguration)];
  }
  if (prop !== 'trackCustomPaywallImpression') {
    return args;
  }
  return [getNativeTrackCustomPaywallImpressionOptions(args[0] as TrackCustomPaywallImpressionOptions)];
}

const methods: Methods = {};
for (const method of Object.keys(COMMANDS)) {
  const call = (...args: unknown[]) => {
    const result = normalizeRejection(
      method === 'setMockWebResults' && getPlatform() === 'web'
        ? setMockWebResults(args[0] as { shouldMockWebResults: boolean })
        : implementation().then((target) => target[method]!.apply(target, toNativeArgs(method, args))),
    );
    return method === 'redeemWebPurchase' ? normalizeRedemptionError(result) : result;
  };
  Object.defineProperty(call, 'name', { value: method, writable: false, configurable: false });
  methods[method] = call;
}
/** purchases-capacitor's API; `configure` also takes the keys of every store (`apiKeys`) */
type TauriPurchasesPlugin = Omit<PurchasesPlugin, 'configure'> & {
  configure(configuration: TauriPurchasesConfiguration): Promise<void>;
};
const Purchases = methods as unknown as TauriPurchasesPlugin;

export * from './definitions.js';
export { ExceptionCode, PurchasesTauriException } from './bridge.js';
export { apiKeyFor, getStore } from './store.js';
export type { ApiKeys, DeviceStore, TauriPurchasesConfiguration } from './store.js';
export type { TauriPurchasesPlugin };
export { Purchases };
