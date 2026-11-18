import type { BILLING_FEATURE, CustomerInfo, CustomerInfoUpdateListener, IN_APP_MESSAGE_TYPE, IntroEligibility, LOG_LEVEL, LogHandler, LogInResult, MakePurchaseResult, PurchasesConfiguration, PurchasesEntitlementInfo, PurchasesOffering, PurchasesOfferings, PurchasesPromotionalOffer, PurchasesStoreProduct, PurchasesStoreTransaction, PurchasesVirtualCurrencies, PurchasesWinBackOffer, ShouldPurchasePromoProductListener, Storefront, WebPurchaseRedemption, WebPurchaseRedemptionResult } from '@revenuecat/purchases-typescript-internal-esm';
import { REFUND_REQUEST_STATUS } from '@revenuecat/purchases-typescript-internal-esm';
import type { GetEligibleWinBackOffersForPackageOptions, GetEligibleWinBackOffersForProductOptions, GetProductOptions, GetPromotionalOfferOptions, PurchaseDiscountedPackageOptions, PurchaseDiscountedProductOptions, PurchasePackageOptions, PurchasePackageWithWinBackOfferOptions, PurchaseProductWithWinBackOfferOptions, PurchasesPlugin, PurchaseStoreProductOptions, PurchaseSubscriptionOptionOptions, SyncAmazonPurchaseOptions, SyncObserverModeAmazonPurchaseOptions, TrackCustomPaywallImpressionOptions } from './definitions.js';
import { WebPlugin } from './web-plugin.js';
export declare class PurchasesBrowser extends WebPlugin implements PurchasesPlugin {
    /** overridePreferredUILocale: the purchase screen's language (purchases-js picks the browser's otherwise) */
    private locale;
    /** setEmail: prefills the purchase screen's email */
    private email;
    private customerInfoListeners;
    private nextListenerId;
    private notOnWeb;
    private common;
    configure(configuration: PurchasesConfiguration): Promise<void>;
    getVirtualCurrencies(): Promise<{
        virtualCurrencies: PurchasesVirtualCurrencies;
    }>;
    invalidateVirtualCurrenciesCache(): Promise<void>;
    getCachedVirtualCurrencies(): Promise<{
        cachedVirtualCurrencies: PurchasesVirtualCurrencies | null;
    }>;
    parseAsWebPurchaseRedemption(_options: {
        urlString: string;
    }): Promise<{
        webPurchaseRedemption: WebPurchaseRedemption | null;
    }>;
    redeemWebPurchase(_options: {
        webPurchaseRedemption: WebPurchaseRedemption;
    }): Promise<WebPurchaseRedemptionResult>;
    /** Turned into the stand-in (web.ts) by the plugin's entry; here it only answers */
    setMockWebResults(_options: {
        shouldMockWebResults: boolean;
    }): Promise<void>;
    setSimulatesAskToBuyInSandbox(_options: {
        simulatesAskToBuyInSandbox: boolean;
    }): Promise<void>;
    /** Kept, as in React Native's browser mode, but nothing calls it back: the web has no store to tell of changes */
    addCustomerInfoUpdateListener(_listener: CustomerInfoUpdateListener): Promise<string>;
    removeCustomerInfoUpdateListener(options: {
        listenerToRemove: string;
    }): Promise<{
        wasRemoved: boolean;
    }>;
    addShouldPurchasePromoProductListener(_listener: ShouldPurchasePromoProductListener): Promise<string>;
    removeShouldPurchasePromoProductListener(_listenerToRemove: string): Promise<{
        wasRemoved: boolean;
    }>;
    getOfferings(): Promise<PurchasesOfferings>;
    getCurrentOfferingForPlacement(options: {
        placementIdentifier: string;
    }): Promise<PurchasesOffering | null>;
    syncAttributesAndOfferingsIfNeeded(): Promise<PurchasesOfferings>;
    getProducts(_options: GetProductOptions): Promise<{
        products: PurchasesStoreProduct[];
    }>;
    purchaseStoreProduct(_options: PurchaseStoreProductOptions): Promise<MakePurchaseResult>;
    purchaseDiscountedProduct(_options: PurchaseDiscountedProductOptions): Promise<MakePurchaseResult>;
    purchasePackage(options: PurchasePackageOptions): Promise<MakePurchaseResult>;
    purchaseSubscriptionOption(options: PurchaseSubscriptionOptionOptions): Promise<MakePurchaseResult>;
    purchaseDiscountedPackage(_options: PurchaseDiscountedPackageOptions): Promise<MakePurchaseResult>;
    /** On the web there is no store's record to restore: it reads the customer again, as React Native's browser mode */
    restorePurchases(): Promise<{
        customerInfo: CustomerInfo;
    }>;
    recordPurchase(_options: {
        productID: string;
    }): Promise<{
        transaction: PurchasesStoreTransaction;
    }>;
    getAppUserID(): Promise<{
        appUserID: string;
    }>;
    getStorefront(): Promise<Storefront>;
    logIn(options: {
        appUserID: string;
    }): Promise<LogInResult>;
    logOut(): Promise<{
        customerInfo: CustomerInfo;
    }>;
    setLogLevel(options: {
        level: LOG_LEVEL;
    }): Promise<void>;
    setLogHandler(logHandler: LogHandler): Promise<void>;
    getCustomerInfo(): Promise<{
        customerInfo: CustomerInfo;
    }>;
    syncPurchases(): Promise<void>;
    syncObserverModeAmazonPurchase(_options: SyncObserverModeAmazonPurchaseOptions): Promise<void>;
    syncAmazonPurchase(_options: SyncAmazonPurchaseOptions): Promise<void>;
    enableAdServicesAttributionTokenCollection(): Promise<void>;
    isAnonymous(): Promise<{
        isAnonymous: boolean;
    }>;
    /** Unknown for every product, as React Native's browser mode */
    checkTrialOrIntroductoryPriceEligibility(options: {
        productIdentifiers: string[];
    }): Promise<{
        [productId: string]: IntroEligibility;
    }>;
    getPromotionalOffer(_options: GetPromotionalOfferOptions): Promise<PurchasesPromotionalOffer | undefined>;
    getEligibleWinBackOffersForProduct(_options: GetEligibleWinBackOffersForProductOptions): Promise<{
        eligibleWinBackOffers: PurchasesWinBackOffer[];
    }>;
    getEligibleWinBackOffersForPackage(_options: GetEligibleWinBackOffersForPackageOptions): Promise<{
        eligibleWinBackOffers: PurchasesWinBackOffer[];
    }>;
    purchaseProductWithWinBackOffer(_options: PurchaseProductWithWinBackOfferOptions): Promise<MakePurchaseResult>;
    purchasePackageWithWinBackOffer(_options: PurchasePackageWithWinBackOfferOptions): Promise<MakePurchaseResult>;
    invalidateCustomerInfoCache(): Promise<void>;
    presentCodeRedemptionSheet(): Promise<void>;
    setAttributes(attributes: {
        [key: string]: string | null;
    }): Promise<void>;
    setEmail(options: {
        email: string | null;
    }): Promise<void>;
    setPhoneNumber(options: {
        phoneNumber: string | null;
    }): Promise<void>;
    setDisplayName(options: {
        displayName: string | null;
    }): Promise<void>;
    setPushToken(_options: {
        pushToken: string | null;
    }): Promise<void>;
    setProxyURL(options: {
        url: string;
    }): Promise<void>;
    collectDeviceIdentifiers(): Promise<void>;
    setAdjustID(_options: {
        adjustID: string | null;
    }): Promise<void>;
    setAppsflyerID(_options: {
        appsflyerID: string | null;
    }): Promise<void>;
    setFBAnonymousID(_options: {
        fbAnonymousID: string | null;
    }): Promise<void>;
    setMparticleID(_options: {
        mparticleID: string | null;
    }): Promise<void>;
    setCleverTapID(_options: {
        cleverTapID: string | null;
    }): Promise<void>;
    setMixpanelDistinctID(_options: {
        mixpanelDistinctID: string | null;
    }): Promise<void>;
    setFirebaseAppInstanceID(_options: {
        firebaseAppInstanceID: string | null;
    }): Promise<void>;
    setOnesignalID(_options: {
        onesignalID: string | null;
    }): Promise<void>;
    setOnesignalUserID(_options: {
        onesignalUserID: string | null;
    }): Promise<void>;
    setSingularDeviceID(_options: {
        singularDeviceID: string | null;
    }): Promise<void>;
    setAirshipChannelID(_options: {
        airshipChannelID: string | null;
    }): Promise<void>;
    setMediaSource(_options: {
        mediaSource: string | null;
    }): Promise<void>;
    setCampaign(_options: {
        campaign: string | null;
    }): Promise<void>;
    setAdGroup(_options: {
        adGroup: string | null;
    }): Promise<void>;
    setAd(_options: {
        ad: string | null;
    }): Promise<void>;
    setKeyword(_options: {
        keyword: string | null;
    }): Promise<void>;
    setCreative(_options: {
        creative: string | null;
    }): Promise<void>;
    /** Always, as React Native's browser mode (Web Billing has no device-side switch to turn purchases off) */
    canMakePayments(_options?: {
        features?: BILLING_FEATURE[];
    }): Promise<{
        canMakePayments: boolean;
    }>;
    beginRefundRequestForActiveEntitlement(): Promise<{
        refundRequestStatus: REFUND_REQUEST_STATUS;
    }>;
    beginRefundRequestForEntitlement(_options: {
        entitlementInfo: PurchasesEntitlementInfo;
    }): Promise<{
        refundRequestStatus: REFUND_REQUEST_STATUS;
    }>;
    beginRefundRequestForProduct(_options: {
        storeProduct: PurchasesStoreProduct;
    }): Promise<{
        refundRequestStatus: REFUND_REQUEST_STATUS;
    }>;
    showInAppMessages(_options?: {
        messageTypes?: IN_APP_MESSAGE_TYPE[];
    }): Promise<void>;
    isConfigured(): Promise<{
        isConfigured: boolean;
    }>;
    overridePreferredUILocale(options: {
        locale: string | null;
    }): Promise<void>;
    trackCustomPaywallImpression(_options?: TrackCustomPaywallImpressionOptions): Promise<void>;
    /** Presents purchases-js's purchase screen over the page and resolves when the person closes it */
    private purchase;
}
