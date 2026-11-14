// purchases-capacitor: src/index.ts
//
// Capacitor's registerPlugin becomes the plugin's Tauri commands (createNativePlugin), and its callbacks
// (addCustomerInfoUpdateListener, setLogHandler) Tauri channels. The rest is purchases-capacitor's: off iOS and
// Android the web stand-in answers, and rejections are filled in to PurchasesError.
import { Channel } from '@tauri-apps/api/core';
import { normalizePurchasesError } from '@revenuecat/purchases-typescript-internal-esm';
import { getPlatform, invokeCommand } from './bridge.js';
import { COMMANDS } from './commands.js';
import { PurchasesWeb } from './web.js';
const PLUGIN = 'purchases-tauri';
/** The one method whose "nothing" is null (PurchasesOffering | null); Tauri's null is undefined for the others */
const RESOLVES_NULL = new Set(['getCurrentOfferingForPlacement']);
function createNativePlugin() {
    const plugin = {};
    for (const [method, command] of Object.entries(COMMANDS)) {
        plugin[method] = async (options) => {
            const result = await invokeCommand(PLUGIN, command, options);
            return result === null && !RESOLVES_NULL.has(method) ? undefined : result;
        };
    }
    // Capacitor keeps these calls alive and calls back on them; here the plugin sends on a channel
    plugin.addCustomerInfoUpdateListener = async (listener) => {
        const handler = new Channel();
        handler.onmessage = (customerInfo) => listener(customerInfo);
        const { callbackId } = await invokeCommand(PLUGIN, COMMANDS.addCustomerInfoUpdateListener, {
            handler,
        });
        return callbackId;
    };
    plugin.setLogHandler = async (logHandler) => {
        const handler = new Channel();
        handler.onmessage = (log) => logHandler(log.logLevel, log.message);
        await invokeCommand(PLUGIN, COMMANDS.setLogHandler, { handler });
    };
    return plugin;
}
let native;
let web;
/** The native plugin on iOS and Android, the web stand-in elsewhere (Capacitor's registerPlugin with `web`) */
function implementation() {
    if (getPlatform() === 'web') {
        return (web ??= new PurchasesWeb());
    }
    return (native ??= createNativePlugin());
}
function normalizeRejection(result) {
    if (!(result instanceof Promise)) {
        return result;
    }
    return result.then(undefined, (error) => {
        throw normalizePurchasesError(error);
    });
}
function normalizeRedemptionError(result) {
    if (!(result instanceof Promise)) {
        return result;
    }
    return result.then((redemption) => {
        normalizePurchasesError(redemption?.error);
        return redemption;
    });
}
function getNativeTrackCustomPaywallImpressionOptions(options) {
    const offering = options?.offering;
    const nativeOptions = {};
    if (options?.paywallId != null) {
        nativeOptions.paywallId = options.paywallId;
    }
    if (offering != null) {
        nativeOptions.offeringId = offering.identifier;
        const presentedOfferingContext = offering.availablePackages[0]?.presentedOfferingContext;
        if (presentedOfferingContext != null) {
            nativeOptions.presentedOfferingContext = presentedOfferingContext;
        }
    }
    else if (options?.offeringId != null) {
        nativeOptions.offeringId = options.offeringId;
    }
    return nativeOptions;
}
function toNativeArgs(prop, args) {
    if (prop !== 'trackCustomPaywallImpression') {
        return args;
    }
    return [getNativeTrackCustomPaywallImpressionOptions(args[0])];
}
const methods = {};
for (const method of Object.keys(COMMANDS)) {
    const call = (...args) => {
        const target = implementation();
        const result = normalizeRejection(target[method].apply(target, toNativeArgs(method, args)));
        return method === 'redeemWebPurchase' ? normalizeRedemptionError(result) : result;
    };
    Object.defineProperty(call, 'name', { value: method, writable: false, configurable: false });
    methods[method] = call;
}
const Purchases = methods;
export * from './definitions.js';
export { ExceptionCode, PurchasesTauriException } from './bridge.js';
export { Purchases };
