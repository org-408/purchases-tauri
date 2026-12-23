// purchases-capacitor-ui: src/index.ts
//
// Capacitor's registerPlugin becomes the plugin's Tauri commands (createNativePlugin), and Capacitor's plugin
// listeners Tauri's plugin listeners (addPluginListener). The rest is purchases-capacitor-ui's.
import { addPluginListener } from '@tauri-apps/api/core';
import { normalizePurchasesError } from '@revenuecat/purchases-typescript-internal-esm';
import { ExceptionCode, PurchasesTauriException, getPlatform, invokeCommand } from './bridge.js';
import { COMMANDS } from './commands.js';
import { FLOW_PRESENTATION_MODE, IOS_PAYWALL_PRESENTATION_STYLE, ANDROID_PAYWALL_PRESENTATION_STYLE, PAYWALL_PRESENTATION_RESULT, PURCHASE_LOGIC_RESULT, } from './definitions.js';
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
        completePaywallPresentation: done(COMMANDS.completePaywallPresentation),
        resolveErrorDialog: done(COMMANDS.resolveErrorDialog),
        detachPaywallPresenter: done(COMMANDS.detachPaywallPresenter),
        detachErrorDialogFactory: done(COMMANDS.detachErrorDialogFactory),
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
let globalPaywallPresenter = null;
let globalErrorDialogFactory = null;
const warnCheckpoint = (message) => (error) => console.warn(`[RevenueCatUI] ${message}`, error);
function toErrorDialogOutcome(value) {
    if (typeof value === 'object' && value !== null) {
        const outcome = value;
        if (outcome.type === 'useDefault' || outcome.type === 'suppress') {
            return { type: outcome.type };
        }
        if (outcome.type === 'show' && typeof outcome.dialog === 'object' && outcome.dialog !== null) {
            const { message, primaryButtonTitle } = outcome.dialog;
            if (typeof message === 'string' &&
                message.length > 0 &&
                typeof primaryButtonTitle === 'string' &&
                primaryButtonTitle.length > 0) {
                return { type: 'show', dialog: { message, primaryButtonTitle } };
            }
        }
    }
    throw new Error('errorDialogFactory must return a show outcome with non-empty message and primaryButtonTitle, useDefault, or suppress.');
}
const RevenueCatUI = {
    async checkpoint(identifier, onPassed, params = {}) {
        if (getPlatform() !== 'ios' && getPlatform() !== 'android') {
            throw new Error('[RevenueCatUI] Checkpoints require a native iOS or Android build.');
        }
        const callId = `${checkpointCallIdPrefix}-${++nextCheckpointCallId}`;
        const paywallPresenter = params.paywallPresenter === undefined ? globalPaywallPresenter : params.paywallPresenter;
        const errorDialogFactory = params.errorDialogFactory ?? globalErrorDialogFactory;
        let active = true;
        let detached = false;
        let activePaywallRequestId = null;
        const handles = [];
        let removal;
        const removeListeners = () => {
            active = false;
            return (removal ??= Promise.all(handles.map((handle) => handle.remove())).then(() => undefined));
        };
        const removeListenersLater = () => void removeListeners().catch(warnCheckpoint('Failed to remove checkpoint listener:'));
        try {
            // Register before starting: an unconfigured checkpoint identifier may pass immediately.
            handles.push(await nativePlugin.addListener('checkpointPassed', (event) => {
                if (!active || event.callId !== callId)
                    return;
                removeListenersLater();
                onPassed(event.result);
            }));
            if (errorDialogFactory) {
                handles.push(await nativePlugin.addListener('checkpointErrorDialogRequested', async (event) => {
                    if (detached || event.callId !== callId)
                        return;
                    let outcome = { type: 'useDefault' };
                    try {
                        outcome = toErrorDialogOutcome(await errorDialogFactory(event.error));
                    }
                    catch (error) {
                        warnCheckpoint('Using the default checkpoint error dialog because errorDialogFactory failed:')(error);
                    }
                    if (detached)
                        return;
                    const dialog = outcome.type === 'show'
                        ? { message: outcome.dialog.message, buttonTitle: outcome.dialog.primaryButtonTitle }
                        : {};
                    await nativePlugin
                        .resolveErrorDialog({ requestId: event.requestId, type: outcome.type, ...dialog })
                        .catch(warnCheckpoint('Failed to resolve checkpoint error dialog:'));
                }));
            }
            if (paywallPresenter) {
                handles.push(await nativePlugin.addListener('checkpointPaywallPresentation', (event) => {
                    // After detach, native already backed out requests that had not reached the presenter.
                    if (detached || event.callId !== callId)
                        return;
                    activePaywallRequestId = event.requestId;
                    let didComplete = false;
                    const complete = (result) => {
                        if (didComplete)
                            return;
                        didComplete = true;
                        activePaywallRequestId = null;
                        void nativePlugin
                            .completePaywallPresentation({ requestId: event.requestId, result })
                            .catch(warnCheckpoint('Failed to complete checkpoint paywall presentation:'));
                        if (result === PAYWALL_PRESENTATION_RESULT.NAVIGATED_BACK) {
                            removeListenersLater();
                        }
                    };
                    const presentationParams = { ...event.params, customVariables: event.params.customVariables ?? {} };
                    try {
                        Promise.resolve(paywallPresenter(presentationParams, complete)).catch(() => complete(PAYWALL_PRESENTATION_RESULT.NAVIGATED_BACK));
                    }
                    catch {
                        complete(PAYWALL_PRESENTATION_RESULT.NAVIGATED_BACK);
                    }
                }));
            }
            await nativePlugin.checkpoint({
                identifier,
                callId,
                ...(params.customVariables !== undefined ? { customVariables: params.customVariables } : {}),
                presentationMode: params.presentationMode ?? FLOW_PRESENTATION_MODE.DEFAULT,
                hasErrorDialogFactory: errorDialogFactory != null,
                useCustomPresenter: paywallPresenter != null,
            });
        }
        catch (error) {
            detached = true;
            await removeListeners().catch(warnCheckpoint('Failed to remove checkpoint listener:'));
            throw error;
        }
        return async () => {
            const detaching = [];
            if (!detached) {
                detached = true;
                if (paywallPresenter) {
                    detaching.push(nativePlugin.detachPaywallPresenter({ callId, activeRequestId: activePaywallRequestId }));
                }
                if (errorDialogFactory) {
                    detaching.push(nativePlugin.detachErrorDialogFactory({ callId }));
                }
            }
            await Promise.all([removeListeners(), ...detaching]);
        };
    },
    setPaywallPresenter(presenter) {
        globalPaywallPresenter = presenter;
    },
    setErrorDialogFactory(factory) {
        globalErrorDialogFactory = factory;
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
export { hasEntitlement } from './checkpoints.js';
export { ExceptionCode, PurchasesTauriException } from './bridge.js';
export { PAYWALL_RESULT } from '@revenuecat/purchases-typescript-internal-esm';
export { RevenueCatUI };
