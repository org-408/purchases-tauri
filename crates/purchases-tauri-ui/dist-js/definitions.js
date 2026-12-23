import { PAYWALL_RESULT } from '@revenuecat/purchases-typescript-internal-esm';
/**
 * How the native SDK presents the flow selected by a checkpoint.
 *
 * @experimental This API is experimental and may be changed or removed in a future release.
 */
export var FLOW_PRESENTATION_MODE;
(function (FLOW_PRESENTATION_MODE) {
    /** Let the native SDK choose how to present the flow. */
    FLOW_PRESENTATION_MODE["DEFAULT"] = "DEFAULT";
    /** Present the flow as a modal that covers the whole screen. */
    FLOW_PRESENTATION_MODE["MODAL_FULL_SCREEN"] = "MODAL_FULL_SCREEN";
    /** Present the flow as a modal sheet over the app's content. */
    FLOW_PRESENTATION_MODE["MODAL_SHEET"] = "MODAL_SHEET";
})(FLOW_PRESENTATION_MODE || (FLOW_PRESENTATION_MODE = {}));
/**
 * Possible outcomes from a custom {@link PurchaseLogic} operation.
 */
export var PURCHASE_LOGIC_RESULT;
(function (PURCHASE_LOGIC_RESULT) {
    /** The purchase or restore completed successfully. */
    PURCHASE_LOGIC_RESULT["SUCCESS"] = "SUCCESS";
    /** The user cancelled the purchase or restore. */
    PURCHASE_LOGIC_RESULT["CANCELLATION"] = "CANCELLATION";
    /** The purchase or restore failed with an error. */
    PURCHASE_LOGIC_RESULT["ERROR"] = "ERROR";
})(PURCHASE_LOGIC_RESULT || (PURCHASE_LOGIC_RESULT = {}));
/** @see {@link IOSPaywallPresentationStyle} */
export const IOS_PAYWALL_PRESENTATION_STYLE = {
    /** Presents the paywall in full-screen mode. */
    FULL_SCREEN: 'FULL_SCREEN',
    /** Presents the paywall as a sheet. This is the default on iOS. */
    SHEET: 'SHEET',
};
/** @see {@link AndroidPaywallPresentationStyle} */
export const ANDROID_PAYWALL_PRESENTATION_STYLE = {
    /** Presents the paywall in full-screen mode. This is the default on Android. */
    FULL_SCREEN: 'FULL_SCREEN',
};
/** Convenience presets for {@link PaywallPresentationConfiguration}. */
export const PaywallPresentationConfiguration = {
    /** Full-screen presentation on all platforms. */
    FULL_SCREEN: {
        ios: IOS_PAYWALL_PRESENTATION_STYLE.FULL_SCREEN,
        android: ANDROID_PAYWALL_PRESENTATION_STYLE.FULL_SCREEN,
    },
    /** Default presentation: sheet on iOS, full-screen on Android. */
    DEFAULT: {
        ios: IOS_PAYWALL_PRESENTATION_STYLE.SHEET,
        android: ANDROID_PAYWALL_PRESENTATION_STYLE.FULL_SCREEN,
    },
};
// Using the enum from purchases-typescript-internal-esm instead of defining our own
export { PAYWALL_RESULT as PaywallResultEnum };
/**
 * How an app-owned checkpoint paywall presentation ended.
 *
 * @experimental This API is experimental and may be changed or removed in a future release.
 */
export var PAYWALL_PRESENTATION_RESULT;
(function (PAYWALL_PRESENTATION_RESULT) {
    /** The user continued. Permit checkpoint continuation after purchase synchronization. */
    PAYWALL_PRESENTATION_RESULT["CONTINUED"] = "CONTINUED";
    /** The user closed the paywall. Permit checkpoint continuation after purchase synchronization. */
    PAYWALL_PRESENTATION_RESULT["CLOSED"] = "CLOSED";
    /** The user navigated back. Stop the checkpoint without calling `onPassed`. */
    PAYWALL_PRESENTATION_RESULT["NAVIGATED_BACK"] = "NAVIGATED_BACK";
})(PAYWALL_PRESENTATION_RESULT || (PAYWALL_PRESENTATION_RESULT = {}));
