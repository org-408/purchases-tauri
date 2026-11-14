import { WebPlugin } from './web-plugin.js';
import type { PluginListenerHandle } from './web-plugin.js';
import type { CheckpointParams, CheckpointResult, PaywallResult, PresentPaywallIfNeededOptions, PresentPaywallOptions, RevenueCatUIPlugin } from './definitions.js';
export declare class RevenueCatUIWeb extends WebPlugin implements RevenueCatUIPlugin {
    private shouldMockWebResults;
    private webNotSupportedErrorMessage;
    constructor();
    checkpoint(_identifier: string, _onPassed: (result: CheckpointResult) => void, _params?: CheckpointParams): Promise<() => Promise<void>>;
    setMockWebResults(options: {
        shouldMockWebResults: boolean;
    }): Promise<void>;
    presentPaywall(options?: PresentPaywallOptions): Promise<PaywallResult>;
    presentPaywallIfNeeded(options: PresentPaywallIfNeededOptions): Promise<PaywallResult>;
    presentCustomerCenter(): Promise<void>;
    resumePurchaseInitiated(_options: {
        requestId: string;
        shouldProceed: boolean;
    }): Promise<void>;
    resumePurchaseLogicPurchase(_options: {
        requestId: string;
        result: string;
        error?: {
            code?: string;
            message?: string;
        };
    }): Promise<void>;
    resumePurchaseLogicRestore(_options: {
        requestId: string;
        result: string;
        error?: {
            code?: string;
            message?: string;
        };
    }): Promise<void>;
    addListener(eventName: string, listener: (...args: any[]) => void): Promise<PluginListenerHandle>;
    removeAllListeners(): Promise<void>;
    private mockNonReturningFunctionIfEnabled;
    private mockReturningFunctionIfEnabled;
}
