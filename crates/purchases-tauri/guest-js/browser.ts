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
import type {
  BILLING_FEATURE,
  CustomerInfo,
  CustomerInfoUpdateListener,
  IN_APP_MESSAGE_TYPE,
  IntroEligibility,
  LOG_LEVEL,
  LogHandler,
  LogInResult,
  MakePurchaseResult,
  PurchasesConfiguration,
  PurchasesEntitlementInfo,
  PurchasesOffering,
  PurchasesOfferings,
  PurchasesPromotionalOffer,
  PurchasesStoreProduct,
  PurchasesStoreTransaction,
  PurchasesVirtualCurrencies,
  PurchasesWinBackOffer,
  ShouldPurchasePromoProductListener,
  Storefront,
  WebPurchaseRedemption,
  WebPurchaseRedemptionResult,
} from '@revenuecat/purchases-typescript-internal-esm';
import { INTRO_ELIGIBILITY_STATUS, REFUND_REQUEST_STATUS } from '@revenuecat/purchases-typescript-internal-esm';

import type {
  GetEligibleWinBackOffersForPackageOptions,
  GetEligibleWinBackOffersForProductOptions,
  GetProductOptions,
  GetPromotionalOfferOptions,
  PurchaseDiscountedPackageOptions,
  PurchaseDiscountedProductOptions,
  PurchasePackageOptions,
  PurchasePackageWithWinBackOfferOptions,
  PurchaseProductWithWinBackOfferOptions,
  PurchasesPlugin,
  PurchaseStoreProductOptions,
  PurchaseSubscriptionOptionOptions,
  SyncAmazonPurchaseOptions,
  SyncObserverModeAmazonPurchaseOptions,
  TrackCustomPaywallImpressionOptions,
} from './definitions.js';
import { PLUGIN_VERSION } from './version.js';
import { WebPlugin } from './web-plugin.js';

/** The name RevenueCat counts this SDK under (React Native sends 'react-native') */
const FLAVOR = 'tauri';

/** What the shared layer answers, before it is checked against the type it should be */
type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null;
}

// React Native's typeGuards.ts: purchases-js-hybrid-mappings answers Record<string, unknown>; check the shape
// before handing it on as the type.
function isCustomerInfo(value: unknown): value is CustomerInfo {
  return isObject(value) && typeof value['originalAppUserId'] === 'string' && isObject(value['entitlements']);
}
function isOfferings(value: unknown): value is PurchasesOfferings {
  return isObject(value) && isObject(value['all']) && (value['current'] === null || isObject(value['current']));
}
function isOffering(value: unknown): value is PurchasesOffering {
  return (
    isObject(value) &&
    typeof value['identifier'] === 'string' &&
    typeof value['serverDescription'] === 'string' &&
    Array.isArray(value['availablePackages'])
  );
}
function isLogInResult(value: unknown): value is LogInResult {
  return isObject(value) && typeof value['created'] === 'boolean' && isCustomerInfo(value['customerInfo']);
}
function isMakePurchaseResult(value: unknown): value is MakePurchaseResult {
  return (
    isObject(value) &&
    typeof value['productIdentifier'] === 'string' &&
    isCustomerInfo(value['customerInfo']) &&
    isObject(value['transaction'])
  );
}
function isVirtualCurrencies(value: unknown): value is PurchasesVirtualCurrencies {
  return isObject(value) && isObject(value['all']);
}

function checked<T>(value: unknown, guard: (value: unknown) => value is T, typeName: string): T {
  if (guard(value)) {
    return value;
  }
  throw new Error(`Type validation failed: expected ${typeName}, received an invalid structure`);
}

export class PurchasesBrowser extends WebPlugin implements PurchasesPlugin {
  /** overridePreferredUILocale: the purchase screen's language (purchases-js picks the browser's otherwise) */
  private locale: string | null = null;
  /** setEmail: prefills the purchase screen's email */
  private email: string | null = null;
  private customerInfoListeners = new Set<string>();
  private nextListenerId = 0;

  private notOnWeb(method: string): Promise<never> {
    return Promise.reject(this.unimplemented(`${method} is not supported on web.`));
  }

  private common(): PurchasesCommon {
    if (!PurchasesCommon.isConfigured()) {
      throw this.unavailable('Purchases is not configured. Call configure first.');
    }
    return PurchasesCommon.getInstance();
  }

  async configure(configuration: PurchasesConfiguration): Promise<void> {
    PurchasesCommon.configure({
      apiKey: configuration.apiKey,
      appUserId: configuration.appUserID ?? undefined,
      flavor: FLAVOR,
      flavorVersion: PLUGIN_VERSION,
    });
  }

  async getVirtualCurrencies(): Promise<{ virtualCurrencies: PurchasesVirtualCurrencies }> {
    const virtualCurrencies = await this.common().getVirtualCurrencies();
    return { virtualCurrencies: checked(virtualCurrencies, isVirtualCurrencies, 'PurchasesVirtualCurrencies') };
  }
  async invalidateVirtualCurrenciesCache(): Promise<void> {
    this.common().invalidateVirtualCurrenciesCache();
  }
  async getCachedVirtualCurrencies(): Promise<{ cachedVirtualCurrencies: PurchasesVirtualCurrencies | null }> {
    const cached = this.common().getCachedVirtualCurrencies();
    return {
      cachedVirtualCurrencies:
        cached === null ? null : checked(cached, isVirtualCurrencies, 'PurchasesVirtualCurrencies'),
    };
  }
  parseAsWebPurchaseRedemption(_options: {
    urlString: string;
  }): Promise<{ webPurchaseRedemption: WebPurchaseRedemption | null }> {
    return this.notOnWeb('parseAsWebPurchaseRedemption');
  }
  redeemWebPurchase(_options: { webPurchaseRedemption: WebPurchaseRedemption }): Promise<WebPurchaseRedemptionResult> {
    return this.notOnWeb('redeemWebPurchase');
  }
  /** Turned into the stand-in (web.ts) by the plugin's entry; here it only answers */
  async setMockWebResults(_options: { shouldMockWebResults: boolean }): Promise<void> {}
  setSimulatesAskToBuyInSandbox(_options: { simulatesAskToBuyInSandbox: boolean }): Promise<void> {
    return this.notOnWeb('setSimulatesAskToBuyInSandbox');
  }
  /** Kept, as in React Native's browser mode, but nothing calls it back: the web has no store to tell of changes */
  async addCustomerInfoUpdateListener(_listener: CustomerInfoUpdateListener): Promise<string> {
    const id = `browser-${this.nextListenerId++}`;
    this.customerInfoListeners.add(id);
    return id;
  }
  async removeCustomerInfoUpdateListener(options: { listenerToRemove: string }): Promise<{ wasRemoved: boolean }> {
    return { wasRemoved: this.customerInfoListeners.delete(options.listenerToRemove) };
  }
  addShouldPurchasePromoProductListener(_listener: ShouldPurchasePromoProductListener): Promise<string> {
    return this.notOnWeb('addShouldPurchasePromoProductListener');
  }
  removeShouldPurchasePromoProductListener(_listenerToRemove: string): Promise<{ wasRemoved: boolean }> {
    return this.notOnWeb('removeShouldPurchasePromoProductListener');
  }
  async getOfferings(): Promise<PurchasesOfferings> {
    return checked(await this.common().getOfferings(), isOfferings, 'PurchasesOfferings');
  }
  async getCurrentOfferingForPlacement(options: { placementIdentifier: string }): Promise<PurchasesOffering | null> {
    const offering = await this.common().getCurrentOfferingForPlacement(options.placementIdentifier);
    return offering === null ? null : checked(offering, isOffering, 'PurchasesOffering');
  }
  async syncAttributesAndOfferingsIfNeeded(): Promise<PurchasesOfferings> {
    return this.getOfferings();
  }
  getProducts(_options: GetProductOptions): Promise<{ products: PurchasesStoreProduct[] }> {
    return this.notOnWeb('getProducts');
  }
  purchaseStoreProduct(_options: PurchaseStoreProductOptions): Promise<MakePurchaseResult> {
    return this.notOnWeb('purchaseStoreProduct');
  }
  purchaseDiscountedProduct(_options: PurchaseDiscountedProductOptions): Promise<MakePurchaseResult> {
    return this.notOnWeb('purchaseDiscountedProduct');
  }
  async purchasePackage(options: PurchasePackageOptions): Promise<MakePurchaseResult> {
    const { aPackage } = options;
    return this.purchase(aPackage.identifier, aPackage.presentedOfferingContext, undefined);
  }
  async purchaseSubscriptionOption(options: PurchaseSubscriptionOptionOptions): Promise<MakePurchaseResult> {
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
  purchaseDiscountedPackage(_options: PurchaseDiscountedPackageOptions): Promise<MakePurchaseResult> {
    return this.notOnWeb('purchaseDiscountedPackage');
  }
  /** On the web there is no store's record to restore: it reads the customer again, as React Native's browser mode */
  async restorePurchases(): Promise<{ customerInfo: CustomerInfo }> {
    return this.getCustomerInfo();
  }
  recordPurchase(_options: { productID: string }): Promise<{ transaction: PurchasesStoreTransaction }> {
    return this.notOnWeb('recordPurchase');
  }
  async getAppUserID(): Promise<{ appUserID: string }> {
    return { appUserID: this.common().getAppUserId() };
  }
  getStorefront(): Promise<Storefront> {
    return this.notOnWeb('getStorefront');
  }
  async logIn(options: { appUserID: string }): Promise<LogInResult> {
    return checked(await this.common().logIn(options.appUserID), isLogInResult, 'LogInResult');
  }
  async logOut(): Promise<{ customerInfo: CustomerInfo }> {
    return { customerInfo: checked(await this.common().logOut(), isCustomerInfo, 'CustomerInfo') };
  }
  async setLogLevel(options: { level: LOG_LEVEL }): Promise<void> {
    PurchasesCommon.setLogLevel(options.level);
  }
  async setLogHandler(logHandler: LogHandler): Promise<void> {
    PurchasesCommon.setLogHandler((level, message) => logHandler(level as LOG_LEVEL, message));
  }
  async getCustomerInfo(): Promise<{ customerInfo: CustomerInfo }> {
    return { customerInfo: checked(await this.common().getCustomerInfo(), isCustomerInfo, 'CustomerInfo') };
  }
  syncPurchases(): Promise<void> {
    return this.notOnWeb('syncPurchases');
  }
  syncObserverModeAmazonPurchase(_options: SyncObserverModeAmazonPurchaseOptions): Promise<void> {
    return this.notOnWeb('syncObserverModeAmazonPurchase');
  }
  syncAmazonPurchase(_options: SyncAmazonPurchaseOptions): Promise<void> {
    return this.notOnWeb('syncAmazonPurchase');
  }
  enableAdServicesAttributionTokenCollection(): Promise<void> {
    return this.notOnWeb('enableAdServicesAttributionTokenCollection');
  }
  async isAnonymous(): Promise<{ isAnonymous: boolean }> {
    return { isAnonymous: this.common().isAnonymous() };
  }
  /** Unknown for every product, as React Native's browser mode */
  async checkTrialOrIntroductoryPriceEligibility(options: {
    productIdentifiers: string[];
  }): Promise<{ [productId: string]: IntroEligibility }> {
    return Object.fromEntries(
      options.productIdentifiers.map((id) => [
        id,
        {
          status: INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_UNKNOWN,
          description: 'Not available on web.',
        },
      ]),
    );
  }
  getPromotionalOffer(_options: GetPromotionalOfferOptions): Promise<PurchasesPromotionalOffer | undefined> {
    return this.notOnWeb('getPromotionalOffer');
  }
  getEligibleWinBackOffersForProduct(
    _options: GetEligibleWinBackOffersForProductOptions,
  ): Promise<{ eligibleWinBackOffers: PurchasesWinBackOffer[] }> {
    return this.notOnWeb('getEligibleWinBackOffersForProduct');
  }
  getEligibleWinBackOffersForPackage(
    _options: GetEligibleWinBackOffersForPackageOptions,
  ): Promise<{ eligibleWinBackOffers: PurchasesWinBackOffer[] }> {
    return this.notOnWeb('getEligibleWinBackOffersForPackage');
  }
  purchaseProductWithWinBackOffer(_options: PurchaseProductWithWinBackOfferOptions): Promise<MakePurchaseResult> {
    return this.notOnWeb('purchaseProductWithWinBackOffer');
  }
  purchasePackageWithWinBackOffer(_options: PurchasePackageWithWinBackOfferOptions): Promise<MakePurchaseResult> {
    return this.notOnWeb('purchasePackageWithWinBackOffer');
  }
  invalidateCustomerInfoCache(): Promise<void> {
    return this.notOnWeb('invalidateCustomerInfoCache');
  }
  presentCodeRedemptionSheet(): Promise<void> {
    return this.notOnWeb('presentCodeRedemptionSheet');
  }
  async setAttributes(attributes: { [key: string]: string | null }): Promise<void> {
    await this.common().setAttributes(attributes);
  }
  async setEmail(options: { email: string | null }): Promise<void> {
    await this.common().setEmail(options.email);
    this.email = options.email;
  }
  async setPhoneNumber(options: { phoneNumber: string | null }): Promise<void> {
    await this.common().setPhoneNumber(options.phoneNumber);
  }
  async setDisplayName(options: { displayName: string | null }): Promise<void> {
    await this.common().setDisplayName(options.displayName);
  }
  setPushToken(_options: { pushToken: string | null }): Promise<void> {
    return this.notOnWeb('setPushToken');
  }
  async setProxyURL(options: { url: string }): Promise<void> {
    PurchasesCommon.setProxyUrl(options.url);
  }
  collectDeviceIdentifiers(): Promise<void> {
    return this.notOnWeb('collectDeviceIdentifiers');
  }
  setAdjustID(_options: { adjustID: string | null }): Promise<void> {
    return this.notOnWeb('setAdjustID');
  }
  setAppsflyerID(_options: { appsflyerID: string | null }): Promise<void> {
    return this.notOnWeb('setAppsflyerID');
  }
  setFBAnonymousID(_options: { fbAnonymousID: string | null }): Promise<void> {
    return this.notOnWeb('setFBAnonymousID');
  }
  setMparticleID(_options: { mparticleID: string | null }): Promise<void> {
    return this.notOnWeb('setMparticleID');
  }
  setCleverTapID(_options: { cleverTapID: string | null }): Promise<void> {
    return this.notOnWeb('setCleverTapID');
  }
  setMixpanelDistinctID(_options: { mixpanelDistinctID: string | null }): Promise<void> {
    return this.notOnWeb('setMixpanelDistinctID');
  }
  setFirebaseAppInstanceID(_options: { firebaseAppInstanceID: string | null }): Promise<void> {
    return this.notOnWeb('setFirebaseAppInstanceID');
  }
  setOnesignalID(_options: { onesignalID: string | null }): Promise<void> {
    return this.notOnWeb('setOnesignalID');
  }
  setOnesignalUserID(_options: { onesignalUserID: string | null }): Promise<void> {
    return this.notOnWeb('setOnesignalUserID');
  }
  setSingularDeviceID(_options: { singularDeviceID: string | null }): Promise<void> {
    return this.notOnWeb('setSingularDeviceID');
  }
  setAirshipChannelID(_options: { airshipChannelID: string | null }): Promise<void> {
    return this.notOnWeb('setAirshipChannelID');
  }
  setMediaSource(_options: { mediaSource: string | null }): Promise<void> {
    return this.notOnWeb('setMediaSource');
  }
  setCampaign(_options: { campaign: string | null }): Promise<void> {
    return this.notOnWeb('setCampaign');
  }
  setAdGroup(_options: { adGroup: string | null }): Promise<void> {
    return this.notOnWeb('setAdGroup');
  }
  setAd(_options: { ad: string | null }): Promise<void> {
    return this.notOnWeb('setAd');
  }
  setKeyword(_options: { keyword: string | null }): Promise<void> {
    return this.notOnWeb('setKeyword');
  }
  setCreative(_options: { creative: string | null }): Promise<void> {
    return this.notOnWeb('setCreative');
  }
  /** Always, as React Native's browser mode (Web Billing has no device-side switch to turn purchases off) */
  async canMakePayments(_options?: { features?: BILLING_FEATURE[] }): Promise<{ canMakePayments: boolean }> {
    return { canMakePayments: true };
  }
  beginRefundRequestForActiveEntitlement(): Promise<{ refundRequestStatus: REFUND_REQUEST_STATUS }> {
    return this.notOnWeb('beginRefundRequestForActiveEntitlement');
  }
  beginRefundRequestForEntitlement(_options: {
    entitlementInfo: PurchasesEntitlementInfo;
  }): Promise<{ refundRequestStatus: REFUND_REQUEST_STATUS }> {
    return this.notOnWeb('beginRefundRequestForEntitlement');
  }
  beginRefundRequestForProduct(_options: {
    storeProduct: PurchasesStoreProduct;
  }): Promise<{ refundRequestStatus: REFUND_REQUEST_STATUS }> {
    return this.notOnWeb('beginRefundRequestForProduct');
  }
  showInAppMessages(_options?: { messageTypes?: IN_APP_MESSAGE_TYPE[] }): Promise<void> {
    return this.notOnWeb('showInAppMessages');
  }
  async isConfigured(): Promise<{ isConfigured: boolean }> {
    return { isConfigured: PurchasesCommon.isConfigured() };
  }
  async overridePreferredUILocale(options: { locale: string | null }): Promise<void> {
    this.locale = options.locale;
  }
  trackCustomPaywallImpression(_options?: TrackCustomPaywallImpressionOptions): Promise<void> {
    return this.notOnWeb('trackCustomPaywallImpression');
  }

  /** Presents purchases-js's purchase screen over the page and resolves when the person closes it */
  private async purchase(
    packageIdentifier: string,
    presentedOfferingContext: object,
    optionIdentifier: string | undefined,
  ): Promise<MakePurchaseResult> {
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
