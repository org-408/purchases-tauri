import { WebPlugin } from './web-plugin.js';
import type { PluginListenerHandle } from './web-plugin.js';
import type { CheckpointErrorDialogFactory, CheckpointParams, CheckpointResult, PaywallPresenter, PaywallResult, PresentPaywallIfNeededOptions, PresentPaywallOptions, RevenueCatUIPlugin } from './definitions.js';
export declare class RevenueCatUIWeb extends WebPlugin implements RevenueCatUIPlugin {
    private shouldMockWebResults;
    private webNotSupportedErrorMessage;
    constructor();
    /**
     * Checkpoints require a native build, including when mock web results are enabled.
     * @experimental This API is experimental and may be changed or removed in a future release.
     */
    checkpoint(_identifier: string, _onPassed: (result: CheckpointResult) => void, _params?: CheckpointParams): Promise<() => Promise<void>>;
    /**
     * Stores nothing because checkpoints require a native build.
     * @experimental This API is experimental and may be changed or removed in a future release.
     */
    setPaywallPresenter(_presenter: PaywallPresenter | null): void;
    /**
     * Allows shared checkpoint configuration code to run on web.
     * @experimental This API is experimental and may be changed or removed in a future release.
     */
    setErrorDialogFactory(_factory: CheckpointErrorDialogFactory | null): void;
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
