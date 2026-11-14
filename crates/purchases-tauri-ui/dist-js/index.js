// purchases-capacitor-ui: src/index.ts
//
// Capacitor's registerPlugin becomes the plugin's Tauri commands (createNativePlugin), and Capacitor's plugin
// listeners Tauri's plugin listeners (addPluginListener). The rest is purchases-capacitor-ui's.
import { addPluginListener } from '@tauri-apps/api/core';
import { normalizePurchasesError } from '@revenuecat/purchases-typescript-internal-esm';
import { ExceptionCode, PurchasesTauriException, getPlatform, invokeCommand } from './bridge.js';
import { COMMANDS } from './commands.js';
import { FLOW_PRESENTATION_MODE, IOS_PAYWALL_PRESENTATION_STYLE, ANDROID_PAYWALL_PRESENTATION_STYLE, PURCHASE_LOGIC_RESULT, } from './definitions.js';
import { RevenueCatUIWeb } from './web.js';
const PLUGIN = 'purchases-tauri-ui';
function createNativePlugin() {
    const listeners = new Set();
    const call = (command) => (options) => invokeCommand(PLUGIN, command, options);
    const done = (command) => async (options) => {
        await invokeCommand(PLUGIN, command, options);
    };
    return {
        checkpoint: done(COMMANDS.checkpoint),
        presentPaywall: call(COMMANDS.presentPaywall),
        presentPaywallIfNeeded: call(COMMANDS.presentPaywallIfNeeded),
        presentCustomerCenter: done(COMMANDS.presentCustomerCenter),
        // Capacitor rejects a method the native plugin does not register
        setMockWebResults: async () => {
            throw new PurchasesTauriException(`"RevenueCatUI.setMockWebResults()" is not implemented on ${getPlatform()}`, ExceptionCode.Unimplemented);
        },
        resumePurchaseInitiated: done(COMMANDS.resumePurchaseInitiated),
        resumePurchaseLogicPurchase: done(COMMANDS.resumePurchaseLogicPurchase),
        resumePurchaseLogicRestore: done(COMMANDS.resumePurchaseLogicRestore),
        async addListener(eventName, listener) {
            const registered = await addPluginListener(PLUGIN, eventName, listener);
            listeners.add(registered);
            return {
                remove: async () => {
                    listeners.delete(registered);
                    await registered.unregister();
                },
            };
        },
        async removeAllListeners() {
            const all = [...listeners];
            listeners.clear();
            await Promise.all(all.map((registered) => registered.unregister()));
        },
    };
}
let native;
let web;
/** The native plugin on iOS and Android, the web stand-in elsewhere (Capacitor's registerPlugin with `web`) */
const nativePlugin = new Proxy({}, {
    get(_target, prop) {
        const target = getPlatform() === 'web'
            ? (web ??= new RevenueCatUIWeb())
            : (native ??= createNativePlugin());
        const value = Reflect.get(target, prop);
        return typeof value === 'function' ? value.bind(target) : value;
    },
});
function assertValidPresentationConfiguration(config) {
    if (config === undefined) {
        return;
    }
    if (typeof config !== 'object' || config === null) {
        throw new Error(`Invalid presentationConfiguration: expected an object or undefined.`);
    }
    const { ios, android } = config;
    const validIos = Object.values(IOS_PAYWALL_PRESENTATION_STYLE);
    const validAndroid = Object.values(ANDROID_PAYWALL_PRESENTATION_STYLE);
    if (ios !== undefined && !validIos.includes(ios)) {
        throw new Error(`Invalid presentationConfiguration.ios "${String(ios)}". Expected one of: ${validIos.join(', ')}.`);
    }
    if (android !== undefined && !validAndroid.includes(android)) {
        throw new Error(`Invalid presentationConfiguration.android "${String(android)}". Expected one of: ${validAndroid.join(', ')}.`);
    }
}
function resolveNativePresentationOptions(config) {
    if (!config) {
        return {};
    }
    // iOS full-screen takes precedence as the flag that the native bridge understands
    if (config.ios === IOS_PAYWALL_PRESENTATION_STYLE.FULL_SCREEN) {
        return { useFullScreenPresentation: true };
    }
    return {};
}
function serializeResultForNative(result) {
    if (result.result === PURCHASE_LOGIC_RESULT.ERROR && 'error' in result && result.error) {
        return {
            result: result.result,
            error: {
                code: result.error.code,
                message: result.error.message,
            },
        };
    }
    return { result: result.result };
}
async function presentWithListenerSupport(nativeMethod, options, listener, purchaseLogic) {
    const handles = [];
    try {
        // Register PaywallListener event handlers
        if (listener) {
            if (listener.onPurchaseStarted) {
                const cb = listener.onPurchaseStarted;
                handles.push(await nativePlugin.addListener('onPurchaseStarted', (data) => {
                    cb({ packageBeingPurchased: data.packageBeingPurchased ?? data });
                }));
            }
            if (listener.onPurchaseCompleted) {
                const cb = listener.onPurchaseCompleted;
                handles.push(await nativePlugin.addListener('onPurchaseCompleted', (data) => {
                    cb({
                        customerInfo: data.customerInfo,
                        storeTransaction: data.storeTransaction,
                    });
                }));
            }
            if (listener.onPurchaseError) {
                const cb = listener.onPurchaseError;
                handles.push(await nativePlugin.addListener('onPurchaseError', (data) => {
                    cb({ error: normalizePurchasesError(data.error ?? data) });
                }));
            }
            if (listener.onPurchaseCancelled) {
                const cb = listener.onPurchaseCancelled;
                handles.push(await nativePlugin.addListener('onPurchaseCancelled', () => {
                    cb();
                }));
            }
            if (listener.onRestoreStarted) {
                const cb = listener.onRestoreStarted;
                handles.push(await nativePlugin.addListener('onRestoreStarted', () => {
                    cb();
                }));
            }
            if (listener.onRestoreCompleted) {
                const cb = listener.onRestoreCompleted;
                handles.push(await nativePlugin.addListener('onRestoreCompleted', (data) => {
                    cb({ customerInfo: data.customerInfo ?? data });
                }));
            }
            if (listener.onRestoreError) {
                const cb = listener.onRestoreError;
                handles.push(await nativePlugin.addListener('onRestoreError', (data) => {
                    cb({ error: normalizePurchasesError(data.error ?? data) });
                }));
            }
            if (listener.onWebCheckoutOpened) {
                const cb = listener.onWebCheckoutOpened;
                handles.push(await nativePlugin.addListener('onWebCheckoutOpened', () => {
                    cb();
                }));
            }
            if (listener.onUrlOpened) {
                const cb = listener.onUrlOpened;
                handles.push(await nativePlugin.addListener('onUrlOpened', (data) => {
                    cb({ url: data.url });
                }));
            }
            if (listener.onInteraction) {
                handles.push(await nativePlugin.addListener('onInteraction', listener.onInteraction));
            }
        }
        // Always register onPurchaseInitiated so we auto-resume when the user
        // doesn't provide an onPurchaseInitiated callback — otherwise the
        // purchase flow hangs waiting for a resume that never comes.
        // This must be outside the `if (listener)` block because the native
        // delegate adapter always fires this event (even with purchaseLogic only).
        const onPurchaseInitiatedCb = listener?.onPurchaseInitiated;
        handles.push(await nativePlugin.addListener('onPurchaseInitiated', (data) => {
            const requestId = data.requestId;
            const packageBeingPurchased = data.package ?? data.packageBeingPurchased;
            if (onPurchaseInitiatedCb) {
                onPurchaseInitiatedCb({
                    packageBeingPurchased,
                    resumable: {
                        resume(shouldProceed = true) {
                            nativePlugin.resumePurchaseInitiated({ requestId, shouldProceed });
                        },
                    },
                });
            }
            else {
                // No callback provided — auto-proceed with the purchase.
                nativePlugin.resumePurchaseInitiated({ requestId, shouldProceed: true });
            }
        }));
        // Register PurchaseLogic event handlers
        if (purchaseLogic) {
            handles.push(await nativePlugin.addListener('onPerformPurchaseRequest', async (data) => {
                const requestId = data.requestId;
                const packageToPurchase = data.package ?? data.packageBeingPurchased ?? data.packageToPurchase;
                try {
                    const result = await purchaseLogic.performPurchase({ packageToPurchase });
                    await nativePlugin.resumePurchaseLogicPurchase({
                        requestId,
                        ...serializeResultForNative(result),
                    });
                }
                catch (e) {
                    await nativePlugin.resumePurchaseLogicPurchase({
                        requestId,
                        result: PURCHASE_LOGIC_RESULT.ERROR,
                        error: { message: e?.message ?? 'Unknown error' },
                    });
                }
            }));
            handles.push(await nativePlugin.addListener('onPerformRestoreRequest', async (data) => {
                const requestId = data.requestId;
                try {
                    const result = await purchaseLogic.performRestore();
                    await nativePlugin.resumePurchaseLogicRestore({
                        requestId,
                        ...serializeResultForNative(result),
                    });
                }
                catch (e) {
                    await nativePlugin.resumePurchaseLogicRestore({
                        requestId,
                        result: PURCHASE_LOGIC_RESULT.ERROR,
                        error: { message: e?.message ?? 'Unknown error' },
                    });
                }
            }));
        }
        // Call native with serializable-only options
        const nativeOptions = {
            ...options,
            hasPaywallListener: !!listener,
            hasPurchaseLogic: !!purchaseLogic,
        };
        // Remove non-serializable fields
        delete nativeOptions.listener;
        delete nativeOptions.purchaseLogic;
        return await nativeMethod(nativeOptions);
    }
    finally {
        // Clean up all registered listeners
        for (const handle of handles) {
            await handle.remove();
        }
    }
}
const checkpointCallIdPrefix = `${Date.now()}-${Math.random()}`;
let nextCheckpointCallId = 0;
const RevenueCatUI = {
    async checkpoint(identifier, onPassed, params = {}) {
        if (getPlatform() !== 'ios' && getPlatform() !== 'android') {
            throw new Error('[RevenueCatUI] Checkpoints require a native iOS or Android build.');
        }
        const callId = `${checkpointCallIdPrefix}-${++nextCheckpointCallId}`;
        let active = true;
        let removal;
        // Register before starting: an unconfigured checkpoint identifier may pass immediately.
        const handle = await nativePlugin.addListener('checkpointPassed', (event) => {
            if (!active || event.callId !== callId)
                return;
            active = false;
            removal = handle.remove();
            void removal.catch((error) => console.warn('[RevenueCatUI] Failed to remove checkpoint listener:', error));
            onPassed(event.result);
        });
        const remove = () => {
            active = false;
            return (removal ??= handle.remove());
        };
        try {
            await nativePlugin.checkpoint({
                identifier,
                callId,
                ...(params.customVariables !== undefined ? { customVariables: params.customVariables } : {}),
                presentationMode: params.presentationMode ?? FLOW_PRESENTATION_MODE.DEFAULT,
            });
        }
        catch (error) {
            await remove().catch((cleanupError) => console.warn('[RevenueCatUI] Failed to remove checkpoint listener:', cleanupError));
            throw error;
        }
        return remove;
    },
    async presentPaywall(options) {
        assertValidPresentationConfiguration(options?.presentationConfiguration);
        const { presentationConfiguration, listener, purchaseLogic, ...rest } = options ?? {};
        const nativeOpts = {
            ...rest,
            ...resolveNativePresentationOptions(presentationConfiguration),
        };
        if (!listener && !purchaseLogic) {
            return nativePlugin.presentPaywall(nativeOpts);
        }
        return presentWithListenerSupport((opts) => nativePlugin.presentPaywall(opts), nativeOpts, listener, purchaseLogic);
    },
    async presentPaywallIfNeeded(options) {
        assertValidPresentationConfiguration(options?.presentationConfiguration);
        const { presentationConfiguration, listener, purchaseLogic, ...rest } = options;
        const nativeOpts = {
            ...rest,
            ...resolveNativePresentationOptions(presentationConfiguration),
        };
        if (!listener && !purchaseLogic) {
            return nativePlugin.presentPaywallIfNeeded(nativeOpts);
        }
        return presentWithListenerSupport((opts) => nativePlugin.presentPaywallIfNeeded(opts), nativeOpts, listener, purchaseLogic);
    },
    async presentCustomerCenter() {
        return nativePlugin.presentCustomerCenter();
    },
    // Capacitor's plugin always has the method (its proxy hands one back for any name), so it is always set
    async setMockWebResults(options) {
        return nativePlugin.setMockWebResults(options);
    },
    addListener(eventName, listener) {
        return nativePlugin.addListener(eventName, listener);
    },
    removeAllListeners() {
        return nativePlugin.removeAllListeners();
    },
};
export * from './definitions.js';
export { ExceptionCode, PurchasesTauriException } from './bridge.js';
export { PAYWALL_RESULT } from '@revenuecat/purchases-typescript-internal-esm';
export { RevenueCatUI };
