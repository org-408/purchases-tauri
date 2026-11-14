// purchases-capacitor: src/index.ts
//
// Capacitor's registerPlugin becomes the plugin's Tauri commands (createNativePlugin), and its callbacks
// (addCustomerInfoUpdateListener, setLogHandler) Tauri channels. The rest is purchases-capacitor's: off iOS and
// Android the web stand-in answers, and rejections are filled in to PurchasesError.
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
let web: PurchasesPlugin | undefined;

/** The native plugin on iOS and Android, the web stand-in elsewhere (Capacitor's registerPlugin with `web`) */
function implementation(): Methods {
  if (getPlatform() === 'web') {
    return (web ??= new PurchasesWeb()) as unknown as Methods;
  }
  return (native ??= createNativePlugin()) as unknown as Methods;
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
  if (prop !== 'trackCustomPaywallImpression') {
    return args;
  }
  return [getNativeTrackCustomPaywallImpressionOptions(args[0] as TrackCustomPaywallImpressionOptions)];
}

const methods: Methods = {};
for (const method of Object.keys(COMMANDS)) {
  const call = (...args: unknown[]) => {
    const target = implementation();
    const result = normalizeRejection(target[method]!.apply(target, toNativeArgs(method, args)));
    return method === 'redeemWebPurchase' ? normalizeRedemptionError(result) : result;
  };
  Object.defineProperty(call, 'name', { value: method, writable: false, configurable: false });
  methods[method] = call;
}
const Purchases = methods as unknown as PurchasesPlugin;

export * from './definitions.js';
export { ExceptionCode, PurchasesTauriException } from './bridge.js';
export { Purchases };
