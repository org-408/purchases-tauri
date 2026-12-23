// purchases-capacitor-ui: src/web.ts (Capacitor's WebPlugin is web-plugin.ts)
import { WebPlugin } from './web-plugin.js';
import { PAYWALL_RESULT } from '@revenuecat/purchases-typescript-internal-esm';
export class RevenueCatUIWeb extends WebPlugin {
    shouldMockWebResults = false;
    webNotSupportedErrorMessage = 'RevenueCatUI is not supported on web platforms.';
    constructor() {
        super();
    }
    /**
     * Checkpoints require a native build, including when mock web results are enabled.
     * @experimental This API is experimental and may be changed or removed in a future release.
     */
    async checkpoint(_identifier, _onPassed, _params) {
        throw this.unimplemented('Checkpoints require a native iOS or Android build.');
    }
    /**
     * Stores nothing because checkpoints require a native build.
     * @experimental This API is experimental and may be changed or removed in a future release.
     */
    setPaywallPresenter(_presenter) {
        return;
    }
    /**
     * Allows shared checkpoint configuration code to run on web.
     * @experimental This API is experimental and may be changed or removed in a future release.
     */
    setErrorDialogFactory(_factory) {
        return;
    }
    async setMockWebResults(options) {
        this.shouldMockWebResults = options.shouldMockWebResults;
        return Promise.resolve();
    }
    async presentPaywall(options) {
        return this.mockReturningFunctionIfEnabled('presentPaywall', {
            result: PAYWALL_RESULT.NOT_PRESENTED,
        }, options);
    }
    async presentPaywallIfNeeded(options) {
        return this.mockReturningFunctionIfEnabled('presentPaywallIfNeeded', {
            result: PAYWALL_RESULT.NOT_PRESENTED,
        }, options);
    }
    async presentCustomerCenter() {
        return this.mockNonReturningFunctionIfEnabled('presentCustomerCenter');
    }
    async resumePurchaseInitiated(_options) {
        return this.mockNonReturningFunctionIfEnabled('resumePurchaseInitiated');
    }
    async resumePurchaseLogicPurchase(_options) {
        return this.mockNonReturningFunctionIfEnabled('resumePurchaseLogicPurchase');
    }
    async resumePurchaseLogicRestore(_options) {
        return this.mockNonReturningFunctionIfEnabled('resumePurchaseLogicRestore');
    }
    addListener(eventName, listener) {
        if (eventName !== 'paywallDisplayed' && eventName !== 'paywallDismissed') {
            console.warn(`Unsupported event: ${eventName}`);
        }
        return super.addListener(eventName, listener);
    }
    removeAllListeners() {
        return super.removeAllListeners();
    }
    mockNonReturningFunctionIfEnabled(functionName) {
        if (!this.shouldMockWebResults) {
            return Promise.reject(this.webNotSupportedErrorMessage);
        }
        console.log(`${functionName} called on web with mocking enabled. No-op`);
        return Promise.resolve();
    }
    mockReturningFunctionIfEnabled(functionName, returnValue, options) {
        if (!this.shouldMockWebResults) {
            return Promise.reject(this.webNotSupportedErrorMessage);
        }
        console.log(`${functionName} called on web with mocking enabled. Returning mocked value`, options);
        return Promise.resolve(returnValue);
    }
}
