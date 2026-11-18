// react-native-purchases: src/browser/nativeModule.ts (its "browser mode")
//
// What answers off iOS and Android: on a PC (Tauri's desktop webview) and in a plain browser. As in React Native, the
// work is RevenueCat's `@revenuecat/purchases-js-hybrid-mappings` (PurchasesCommon over `@revenuecat/purchases-js`,
// Web Billing), which answers with the same JSON as the native layer. The methods that have no meaning on the web
// reject, as React Native's do.
//
// Where this differs from React Native's browser module:
// - The methods have purchases-capacitor's shapes (one options object, `{ customerInfo }`), as the rest of this plugin
// - `purchaseSubscriptionOption` buys: it passes the option as `optionIdentifier` (React Native rejects it)
// - `overridePreferredUILocale` and `setEmail` are kept and passed to the purchase as `selectedLocale` and
//   `customerEmail` (React Native leaves the language to the browser and does not prefill the email)
import { PurchasesCommon } from '@revenuecat/purchases-js-hybrid-mappings';
import { INTRO_ELIGIBILITY_STATUS, REFUND_REQUEST_STATUS } from '@revenuecat/purchases-typescript-internal-esm';
import { PLUGIN_VERSION } from './version.js';
import { WebPlugin } from './web-plugin.js';
/** The name RevenueCat counts this SDK under (React Native sends 'react-native') */
const FLAVOR = 'tauri';
function isObject(value) {
    return typeof value === 'object' && value !== null;
}
// React Native's typeGuards.ts: purchases-js-hybrid-mappings answers Record<string, unknown>; check the shape
// before handing it on as the type.
function isCustomerInfo(value) {
    return isObject(value) && typeof value['originalAppUserId'] === 'string' && isObject(value['entitlements']);
}
function isOfferings(value) {
    return isObject(value) && isObject(value['all']) && (value['current'] === null || isObject(value['current']));
}
function isOffering(value) {
    return (isObject(value) &&
        typeof value['identifier'] === 'string' &&
        typeof value['serverDescription'] === 'string' &&
        Array.isArray(value['availablePackages']));
}
function isLogInResult(value) {
    return isObject(value) && typeof value['created'] === 'boolean' && isCustomerInfo(value['customerInfo']);
}
function isMakePurchaseResult(value) {
    return (isObject(value) &&
        typeof value['productIdentifier'] === 'string' &&
        isCustomerInfo(value['customerInfo']) &&
        isObject(value['transaction']));
}
function isVirtualCurrencies(value) {
    return isObject(value) && isObject(value['all']);
}
function checked(value, guard, typeName) {
    if (guard(value)) {
        return value;
    }
    throw new Error(`Type validation failed: expected ${typeName}, received an invalid structure`);
}
export class PurchasesBrowser extends WebPlugin {
    /** overridePreferredUILocale: the purchase screen's language (purchases-js picks the browser's otherwise) */
    locale = null;
    /** setEmail: prefills the purchase screen's email */
    email = null;
    customerInfoListeners = new Set();
    nextListenerId = 0;
    notOnWeb(method) {
        return Promise.reject(this.unimplemented(`${method} is not supported on web.`));
    }
    common() {
        if (!PurchasesCommon.isConfigured()) {
            throw this.unavailable('Purchases is not configured. Call configure first.');
        }
        return PurchasesCommon.getInstance();
    }
    async configure(configuration) {
        PurchasesCommon.configure({
            apiKey: configuration.apiKey,
            appUserId: configuration.appUserID ?? undefined,
            flavor: FLAVOR,
            flavorVersion: PLUGIN_VERSION,
        });
    }
    async getVirtualCurrencies() {
        const virtualCurrencies = await this.common().getVirtualCurrencies();
        return { virtualCurrencies: checked(virtualCurrencies, isVirtualCurrencies, 'PurchasesVirtualCurrencies') };
    }
    async invalidateVirtualCurrenciesCache() {
        this.common().invalidateVirtualCurrenciesCache();
    }
    async getCachedVirtualCurrencies() {
        const cached = this.common().getCachedVirtualCurrencies();
        return {
            cachedVirtualCurrencies: cached === null ? null : checked(cached, isVirtualCurrencies, 'PurchasesVirtualCurrencies'),
        };
    }
    parseAsWebPurchaseRedemption(_options) {
        return this.notOnWeb('parseAsWebPurchaseRedemption');
    }
    redeemWebPurchase(_options) {
        return this.notOnWeb('redeemWebPurchase');
    }
    /** Turned into the stand-in (web.ts) by the plugin's entry; here it only answers */
    async setMockWebResults(_options) { }
    setSimulatesAskToBuyInSandbox(_options) {
        return this.notOnWeb('setSimulatesAskToBuyInSandbox');
    }
    /** Kept, as in React Native's browser mode, but nothing calls it back: the web has no store to tell of changes */
    async addCustomerInfoUpdateListener(_listener) {
        const id = `browser-${this.nextListenerId++}`;
        this.customerInfoListeners.add(id);
        return id;
    }
    async removeCustomerInfoUpdateListener(options) {
        return { wasRemoved: this.customerInfoListeners.delete(options.listenerToRemove) };
    }
    addShouldPurchasePromoProductListener(_listener) {
        return this.notOnWeb('addShouldPurchasePromoProductListener');
    }
    removeShouldPurchasePromoProductListener(_listenerToRemove) {
        return this.notOnWeb('removeShouldPurchasePromoProductListener');
    }
    async getOfferings() {
        return checked(await this.common().getOfferings(), isOfferings, 'PurchasesOfferings');
    }
    async getCurrentOfferingForPlacement(options) {
        const offering = await this.common().getCurrentOfferingForPlacement(options.placementIdentifier);
        return offering === null ? null : checked(offering, isOffering, 'PurchasesOffering');
    }
    async syncAttributesAndOfferingsIfNeeded() {
        return this.getOfferings();
    }
    getProducts(_options) {
        return this.notOnWeb('getProducts');
    }
    purchaseStoreProduct(_options) {
        return this.notOnWeb('purchaseStoreProduct');
    }
    purchaseDiscountedProduct(_options) {
        return this.notOnWeb('purchaseDiscountedProduct');
    }
    async purchasePackage(options) {
        const { aPackage } = options;
        return this.purchase(aPackage.identifier, aPackage.presentedOfferingContext, undefined);
    }
    async purchaseSubscriptionOption(options) {
        const option = options.subscriptionOption;
        const context = option.presentedOfferingContext;
        const offeringId = context?.offeringIdentifier;
        if (!context || !offeringId) {
            throw this.unavailable('The subscription option has no offering to buy it from (presentedOfferingContext).');
        }
        // The shared layer buys a package; find the one the option belongs to in its offering
        const offering = (await this.getOfferings()).all[offeringId];
        const pkg = offering?.availablePackages.find((p) => p.product.identifier === option.productId);
        if (!pkg) {
            throw this.unavailable(`No package for ${option.productId} in the offering ${offeringId}.`);
        }
        return this.purchase(pkg.identifier, pkg.presentedOfferingContext, option.id);
    }
    purchaseDiscountedPackage(_options) {
        return this.notOnWeb('purchaseDiscountedPackage');
    }
    /** On the web there is no store's record to restore: it reads the customer again, as React Native's browser mode */
    async restorePurchases() {
        return this.getCustomerInfo();
    }
    recordPurchase(_options) {
        return this.notOnWeb('recordPurchase');
    }
    async getAppUserID() {
        return { appUserID: this.common().getAppUserId() };
    }
    getStorefront() {
        return this.notOnWeb('getStorefront');
    }
    async logIn(options) {
        return checked(await this.common().logIn(options.appUserID), isLogInResult, 'LogInResult');
    }
    async logOut() {
        return { customerInfo: checked(await this.common().logOut(), isCustomerInfo, 'CustomerInfo') };
    }
    async setLogLevel(options) {
        PurchasesCommon.setLogLevel(options.level);
    }
    async setLogHandler(logHandler) {
        PurchasesCommon.setLogHandler((level, message) => logHandler(level, message));
    }
    async getCustomerInfo() {
        return { customerInfo: checked(await this.common().getCustomerInfo(), isCustomerInfo, 'CustomerInfo') };
    }
    syncPurchases() {
        return this.notOnWeb('syncPurchases');
    }
    syncObserverModeAmazonPurchase(_options) {
        return this.notOnWeb('syncObserverModeAmazonPurchase');
    }
    syncAmazonPurchase(_options) {
        return this.notOnWeb('syncAmazonPurchase');
    }
    enableAdServicesAttributionTokenCollection() {
        return this.notOnWeb('enableAdServicesAttributionTokenCollection');
    }
    async isAnonymous() {
        return { isAnonymous: this.common().isAnonymous() };
    }
    /** Unknown for every product, as React Native's browser mode */
    async checkTrialOrIntroductoryPriceEligibility(options) {
        return Object.fromEntries(options.productIdentifiers.map((id) => [
            id,
            {
                status: INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_UNKNOWN,
                description: 'Not available on web.',
            },
        ]));
    }
    getPromotionalOffer(_options) {
        return this.notOnWeb('getPromotionalOffer');
    }
    getEligibleWinBackOffersForProduct(_options) {
        return this.notOnWeb('getEligibleWinBackOffersForProduct');
    }
    getEligibleWinBackOffersForPackage(_options) {
        return this.notOnWeb('getEligibleWinBackOffersForPackage');
    }
    purchaseProductWithWinBackOffer(_options) {
        return this.notOnWeb('purchaseProductWithWinBackOffer');
    }
    purchasePackageWithWinBackOffer(_options) {
        return this.notOnWeb('purchasePackageWithWinBackOffer');
    }
    invalidateCustomerInfoCache() {
        return this.notOnWeb('invalidateCustomerInfoCache');
    }
    presentCodeRedemptionSheet() {
        return this.notOnWeb('presentCodeRedemptionSheet');
    }
    async setAttributes(attributes) {
        await this.common().setAttributes(attributes);
    }
    async setEmail(options) {
        await this.common().setEmail(options.email);
        this.email = options.email;
    }
    async setPhoneNumber(options) {
        await this.common().setPhoneNumber(options.phoneNumber);
    }
    async setDisplayName(options) {
        await this.common().setDisplayName(options.displayName);
    }
    setPushToken(_options) {
        return this.notOnWeb('setPushToken');
    }
    async setProxyURL(options) {
        PurchasesCommon.setProxyUrl(options.url);
    }
    collectDeviceIdentifiers() {
        return this.notOnWeb('collectDeviceIdentifiers');
    }
    setAdjustID(_options) {
        return this.notOnWeb('setAdjustID');
    }
    setAppsflyerID(_options) {
        return this.notOnWeb('setAppsflyerID');
    }
    setFBAnonymousID(_options) {
        return this.notOnWeb('setFBAnonymousID');
    }
    setMparticleID(_options) {
        return this.notOnWeb('setMparticleID');
    }
    setCleverTapID(_options) {
        return this.notOnWeb('setCleverTapID');
    }
    setMixpanelDistinctID(_options) {
        return this.notOnWeb('setMixpanelDistinctID');
    }
    setFirebaseAppInstanceID(_options) {
        return this.notOnWeb('setFirebaseAppInstanceID');
    }
    setOnesignalID(_options) {
        return this.notOnWeb('setOnesignalID');
    }
    setOnesignalUserID(_options) {
        return this.notOnWeb('setOnesignalUserID');
    }
    setSingularDeviceID(_options) {
        return this.notOnWeb('setSingularDeviceID');
    }
    setAirshipChannelID(_options) {
        return this.notOnWeb('setAirshipChannelID');
    }
    setMediaSource(_options) {
        return this.notOnWeb('setMediaSource');
    }
    setCampaign(_options) {
        return this.notOnWeb('setCampaign');
    }
    setAdGroup(_options) {
        return this.notOnWeb('setAdGroup');
    }
    setAd(_options) {
        return this.notOnWeb('setAd');
    }
    setKeyword(_options) {
        return this.notOnWeb('setKeyword');
    }
    setCreative(_options) {
        return this.notOnWeb('setCreative');
    }
    /** Always, as React Native's browser mode (Web Billing has no device-side switch to turn purchases off) */
    async canMakePayments(_options) {
        return { canMakePayments: true };
    }
    beginRefundRequestForActiveEntitlement() {
        return this.notOnWeb('beginRefundRequestForActiveEntitlement');
    }
    beginRefundRequestForEntitlement(_options) {
        return this.notOnWeb('beginRefundRequestForEntitlement');
    }
    beginRefundRequestForProduct(_options) {
        return this.notOnWeb('beginRefundRequestForProduct');
    }
    showInAppMessages(_options) {
        return this.notOnWeb('showInAppMessages');
    }
    async isConfigured() {
        return { isConfigured: PurchasesCommon.isConfigured() };
    }
    async overridePreferredUILocale(options) {
        this.locale = options.locale;
    }
    trackCustomPaywallImpression(_options) {
        return this.notOnWeb('trackCustomPaywallImpression');
    }
    /** Presents purchases-js's purchase screen over the page and resolves when the person closes it */
    async purchase(packageIdentifier, presentedOfferingContext, optionIdentifier) {
        const result = await this.common().purchasePackage({
            packageIdentifier,
            presentedOfferingContext: { ...presentedOfferingContext },
            optionIdentifier,
            customerEmail: this.email ?? undefined,
            selectedLocale: this.locale ?? undefined,
        });
        return checked(result, isMakePurchaseResult, 'MakePurchaseResult');
    }
}
