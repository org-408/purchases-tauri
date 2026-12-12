// Calls purchases-tauri and purchases-tauri-ui on a device: on start, a suite of the calls that need no one at the
// screen (every result is written to report.json in the app's data folder, for the checks in README); then buttons
// for the ones that open the store's or RevenueCat's screens (buy, restore, paywall, Customer Center, refund).
import { invoke } from '@tauri-apps/api/core';
import {
  DEVICE_IDENTIFIER_COLLECTION_MODE,
  LOG_LEVEL,
  Purchases,
  PurchasesTauriException,
} from 'purchases-tauri';
import type { CustomerInfo, PurchasesOffering, PurchasesPackage } from 'purchases-tauri';
import { PAYWALL_RESULT, RevenueCatUI } from 'purchases-tauri-ui';

type Platform = 'ios' | 'android' | 'web';
const platform: Platform =
  ((globalThis as { __PURCHASES_TAURI__?: { platform?: Platform } }).__PURCHASES_TAURI__?.platform as Platform) ??
  'web';
const apiKey = platform === 'android' ? import.meta.env.VITE_RC_ANDROID_KEY : import.meta.env.VITE_RC_IOS_KEY;
const appUserID = new URLSearchParams(location.search).get('user') ?? 'purchases-tauri-tester';

interface Step {
  name: string;
  ok: boolean;
  /** What came back (a summary), or the error's code / message / readableErrorCode */
  result: unknown;
}

const steps: Step[] = [];
const events: { name: string; at: string; data: unknown }[] = [];
let logs = 0;

const out = document.getElementById('log')!;
const summary = document.getElementById('summary')!;

function errorOf(e: unknown): unknown {
  if (e instanceof Error) {
    const err = e as Error & Record<string, unknown>;
    return {
      class: e instanceof PurchasesTauriException ? 'PurchasesTauriException' : e.constructor.name,
      code: err.code,
      message: err.message,
      readableErrorCode: err.readableErrorCode,
      underlyingErrorMessage: err.underlyingErrorMessage,
      userCancelled: err.userCancelled,
    };
  }
  return e;
}

async function render() {
  const failed = steps.filter((s) => !s.ok);
  summary.textContent = `${platform}: ${steps.length} steps, ${failed.length} failed, ${events.length} events, ${logs} logs`;
  out.textContent = JSON.stringify({ steps, events }, null, 1);
  await invoke('save_report', {
    report: JSON.stringify({ platform, appUserID, logs, steps, events, at: new Date().toISOString() }, null, 1),
  }).catch(() => undefined);
}

/** Runs one call and records it. `expectError` marks a call that should reject (its error is the result). */
async function step<T>(
  name: string,
  run: () => Promise<T>,
  pick: (value: T) => unknown = (v) => v,
  expectError?: (e: Record<string, unknown>) => boolean,
): Promise<T | undefined> {
  try {
    const value = await run();
    steps.push({ name, ok: !expectError, result: pick(value) });
    return value;
  } catch (e) {
    const error = errorOf(e);
    const ok = expectError ? expectError(error as Record<string, unknown>) : false;
    steps.push({ name, ok, result: { error } });
    return undefined;
  } finally {
    await render();
  }
}

const customer = (info: CustomerInfo) => ({
  originalAppUserId: info.originalAppUserId,
  activeEntitlements: Object.keys(info.entitlements.active),
  activeSubscriptions: info.activeSubscriptions,
  managementURL: info.managementURL,
});

const offeringSummary = (o: PurchasesOffering | null | undefined) =>
  o && {
    identifier: o.identifier,
    packages: o.availablePackages.map((p) => ({
      identifier: p.identifier,
      product: p.product.identifier,
      price: p.product.priceString,
      intro: p.product.introPrice?.period ?? null,
      presentedOfferingContext: p.presentedOfferingContext,
    })),
  };

let offering: PurchasesOffering | null = null;

async function suite() {
  // Before configure: purchases-capacitor's guard (rejectIfPurchasesNotConfigured)
  await step('isConfigured (before)', () => Purchases.isConfigured());
  await step(
    'getOfferings (before configure)',
    () => Purchases.getOfferings(),
    (v) => v,
    (e) => e.message === 'Purchases must be configured before calling this function',
  );
  await step('setLogLevel', () => Purchases.setLogLevel({ level: LOG_LEVEL.DEBUG }));
  await step('setLogHandler', () =>
    Purchases.setLogHandler((level, message) => {
      logs += typeof level === 'string' && typeof message === 'string' ? 1 : 0;
    }),
  );
  await step('setSimulatesAskToBuyInSandbox', () =>
    Purchases.setSimulatesAskToBuyInSandbox({ simulatesAskToBuyInSandbox: false }),
  );
  await step('setMockWebResults (native: a no-op)', () => Purchases.setMockWebResults({ shouldMockWebResults: false }));
  await step('configure', () =>
    Purchases.configure({
      apiKey,
      appUserID,
      deviceIdentifierCollectionMode: DEVICE_IDENTIFIER_COLLECTION_MODE.FUNCTIONAL,
      dangerousSettings: { forceAllowTestStoreInReleaseBuilds: false },
    }),
  );
  await step('isConfigured', () => Purchases.isConfigured());
  await step('getAppUserID', () => Purchases.getAppUserID());
  await step('isAnonymous', () => Purchases.isAnonymous());

  let listenerCalls = 0;
  const callbackId = await step('addCustomerInfoUpdateListener', () =>
    Purchases.addCustomerInfoUpdateListener((info) => {
      listenerCalls += 1;
      events.push({ name: 'customerInfoUpdate', at: new Date().toISOString(), data: customer(info) });
      void render();
    }),
  );

  await step(
    'getCustomerInfo',
    () => Purchases.getCustomerInfo(),
    (v) => customer(v.customerInfo),
  );
  const offerings = await step(
    'getOfferings',
    () => Purchases.getOfferings(),
    (v) => ({ current: offeringSummary(v.current), all: Object.keys(v.all) }),
  );
  offering = offerings?.current ?? null;
  await step('getCurrentOfferingForPlacement', () =>
    Purchases.getCurrentOfferingForPlacement({ placementIdentifier: 'purchases-tauri-tester' }).then(
      (o) => offeringSummary(o) ?? o,
    ),
  );
  await step(
    'syncAttributesAndOfferingsIfNeeded',
    () => Purchases.syncAttributesAndOfferingsIfNeeded(),
    (v) => Object.keys(v.all),
  );
  const productIds = offering?.availablePackages.map((p) => p.product.identifier) ?? [];
  await step(
    'getProducts',
    () => Purchases.getProducts({ productIdentifiers: productIds }),
    (v) => v.products.map((p) => `${p.identifier} ${p.priceString} ${p.productCategory}`),
  );
  await step('checkTrialOrIntroductoryPriceEligibility', () =>
    Purchases.checkTrialOrIntroductoryPriceEligibility({ productIdentifiers: productIds }),
  );
  await step('canMakePayments', () => Purchases.canMakePayments());
  await step('getStorefront', () => Purchases.getStorefront());
  await step('getVirtualCurrencies', () => Purchases.getVirtualCurrencies());
  await step('getCachedVirtualCurrencies', () => Purchases.getCachedVirtualCurrencies());
  await step('invalidateVirtualCurrenciesCache', () => Purchases.invalidateVirtualCurrenciesCache());
  await step('parseAsWebPurchaseRedemption', () =>
    Purchases.parseAsWebPurchaseRedemption({ urlString: 'https://example.com/not-a-redemption' }),
  );
  await step('trackCustomPaywallImpression', () =>
    Purchases.trackCustomPaywallImpression({ paywallId: 'purchases-tauri-tester', offering }),
  );
  await step('overridePreferredUILocale', () => Purchases.overridePreferredUILocale({ locale: null }));
  await step('invalidateCustomerInfoCache', () => Purchases.invalidateCustomerInfoCache());
  await step('collectDeviceIdentifiers', () => Purchases.collectDeviceIdentifiers());
  await step('enableAdServicesAttributionTokenCollection', () =>
    Purchases.enableAdServicesAttributionTokenCollection(),
  );

  // The subscriber attributes: every setter
  await step('setAttributes', () => Purchases.setAttributes({ purchases_tauri_tester: 'yes' }));
  await step('setEmail', () => Purchases.setEmail({ email: null }));
  await step('setPhoneNumber', () => Purchases.setPhoneNumber({ phoneNumber: null }));
  await step('setDisplayName', () => Purchases.setDisplayName({ displayName: 'purchases-tauri tester' }));
  await step('setPushToken', () => Purchases.setPushToken({ pushToken: null }));
  await step('setAdjustID', () => Purchases.setAdjustID({ adjustID: null }));
  await step('setAppsflyerID', () => Purchases.setAppsflyerID({ appsflyerID: null }));
  await step('setFBAnonymousID', () => Purchases.setFBAnonymousID({ fbAnonymousID: null }));
  await step('setMparticleID', () => Purchases.setMparticleID({ mparticleID: null }));
  await step('setCleverTapID', () => Purchases.setCleverTapID({ cleverTapID: null }));
  await step('setMixpanelDistinctID', () => Purchases.setMixpanelDistinctID({ mixpanelDistinctID: null }));
  await step('setFirebaseAppInstanceID', () => Purchases.setFirebaseAppInstanceID({ firebaseAppInstanceID: null }));
  await step('setOnesignalID', () => Purchases.setOnesignalID({ onesignalID: null }));
  await step('setOnesignalUserID', () => Purchases.setOnesignalUserID({ onesignalUserID: null }));
  await step('setSingularDeviceID', () => Purchases.setSingularDeviceID({ singularDeviceID: null }));
  await step('setAirshipChannelID', () => Purchases.setAirshipChannelID({ airshipChannelID: null }));
  await step('setMediaSource', () => Purchases.setMediaSource({ mediaSource: null }));
  await step('setCampaign', () => Purchases.setCampaign({ campaign: null }));
  await step('setAdGroup', () => Purchases.setAdGroup({ adGroup: null }));
  await step('setAd', () => Purchases.setAd({ ad: null }));
  await step('setKeyword', () => Purchases.setKeyword({ keyword: null }));
  await step('setCreative', () => Purchases.setCreative({ creative: null }));

  // Store-specific calls answer as purchases-capacitor's plugin does on each platform
  const unsupported = (code: string) => (e: Record<string, unknown>) => e.code === code;
  if (platform === 'ios') {
    await step(
      'purchaseSubscriptionOption (Google Play only)',
      () => Purchases.purchaseSubscriptionOption({ subscriptionOption: {} as never }),
      (v) => v,
      unsupported('UNIMPLEMENTED'),
    );
    await step(
      'syncAmazonPurchase (Amazon only)',
      () =>
        Purchases.syncAmazonPurchase({ productID: 'p', receiptID: 'r', amazonUserID: 'u', purchaseTime: Date.now() }),
      (v) => v,
      unsupported('UNIMPLEMENTED'),
    );
    await step(
      'syncObserverModeAmazonPurchase (Amazon only)',
      () => Purchases.syncObserverModeAmazonPurchase({ productID: 'p', receiptID: 'r', amazonUserID: 'u' }),
      (v) => v,
      unsupported('UNIMPLEMENTED'),
    );
    const product = offering?.availablePackages[0]?.product;
    if (product) {
      await step('getEligibleWinBackOffersForProduct', () => Purchases.getEligibleWinBackOffersForProduct({ product }));
      await step('getEligibleWinBackOffersForPackage', () =>
        Purchases.getEligibleWinBackOffersForPackage({ aPackage: offering!.availablePackages[0]! }),
      );
    }
  } else if (platform === 'android') {
    for (const name of [
      'recordPurchase',
      'purchaseDiscountedProduct',
      'purchaseDiscountedPackage',
      'beginRefundRequestForActiveEntitlement',
    ] as const) {
      await step(
        `${name} (App Store only)`,
        () => (Purchases[name] as (o: unknown) => Promise<unknown>)({ productID: 'p' }),
        (v) => v,
        unsupported('NOT_SUPPORTED'),
      );
    }
    for (const name of ['getEligibleWinBackOffersForProduct', 'purchasePackageWithWinBackOffer'] as const) {
      await step(
        `${name} (App Store only)`,
        () => (Purchases[name] as (o: unknown) => Promise<unknown>)({}),
        (v) => v,
        unsupported('UNAVAILABLE'),
      );
    }
    await step('getPromotionalOffer (App Store only: resolves nothing)', () =>
      Purchases.getPromotionalOffer({} as never),
    );
  }

  // Signing in and out of a second user, then back
  await step(
    'logIn (another user)',
    () => Purchases.logIn({ appUserID: `${appUserID}-2` }),
    (v) => ({ created: v.created, ...customer(v.customerInfo) }),
  );
  await step(
    'logOut',
    () => Purchases.logOut(),
    (v) => customer(v.customerInfo),
  );
  await step(
    'logOut (anonymous: the store error comes back whole)',
    () => Purchases.logOut(),
    (v) => v,
    // the SDKs name it differently: LOGOUT_CALLED_WITH_ANONYMOUS_USER (iOS), LogOutWithAnonymousUserError (Android)
    (e) =>
      e.code === '22' &&
      /LOGOUT_CALLED_WITH_ANONYMOUS_USER|LogOutWithAnonymousUserError/.test(String(e.readableErrorCode)),
  );
  await step(
    'logIn (back)',
    () => Purchases.logIn({ appUserID }),
    (v) => ({ created: v.created, ...customer(v.customerInfo) }),
  );
  await step('syncPurchases', () => Purchases.syncPurchases());

  if (typeof callbackId === 'string') {
    await step('customer info listener was called', async () => {
      if (listenerCalls === 0) throw new Error('no customer info update');
      return listenerCalls;
    });
    await step('removeCustomerInfoUpdateListener', () =>
      Purchases.removeCustomerInfoUpdateListener({ listenerToRemove: callbackId }),
    );
    await step('removeCustomerInfoUpdateListener (again)', () =>
      Purchases.removeCustomerInfoUpdateListener({ listenerToRemove: callbackId }),
    );
  }
  await step(
    'purchasePackage (bad argument: the plugin rejects as Capacitor does)',
    () => Purchases.purchasePackage({ aPackage: { identifier: 'x' } as PurchasesPackage }),
    (v) => v,
    (e) => typeof e.message === 'string' && /presentedOfferingContext/.test(e.message as string),
  );
  await step('logs reached the log handler', async () => {
    if (logs === 0) throw new Error('no logs');
    return logs;
  });
}

function button(label: string, run: () => Promise<unknown>) {
  const b = document.createElement('button');
  b.textContent = label;
  b.dataset.testid = label;
  b.onclick = () => void step(label, run);
  document.getElementById('buttons')!.appendChild(b);
}

const pkg = (id?: string) => offering?.availablePackages.find((p) => !id || p.identifier === id);

const paywallListener = Object.fromEntries(
  [
    'onPurchaseStarted',
    'onPurchaseCompleted',
    'onPurchaseError',
    'onPurchaseCancelled',
    'onRestoreStarted',
    'onRestoreCompleted',
    'onRestoreError',
    'onWebCheckoutOpened',
    'onUrlOpened',
    'onInteraction',
  ].map((name) => [
    name,
    (data?: unknown) => {
      events.push({ name, at: new Date().toISOString(), data: JSON.parse(JSON.stringify(data ?? null)) });
      void render();
    },
  ]),
);

button('buy', () =>
  Purchases.purchasePackage({ aPackage: pkg()! }).then((r) => ({
    productIdentifier: r.productIdentifier,
    ...customer(r.customerInfo),
  })),
);
button('buy option (Google Play)', () => {
  const option = pkg()?.product.defaultOption;
  return Purchases.purchaseSubscriptionOption({ subscriptionOption: option! }).then((r) => ({
    productIdentifier: r.productIdentifier,
    ...customer(r.customerInfo),
  }));
});
button('restore', () => Purchases.restorePurchases().then((r) => customer(r.customerInfo)));
button('customer info', () => Purchases.getCustomerInfo().then((r) => customer(r.customerInfo)));
button('paywall', () => RevenueCatUI.presentPaywall({ offering: offering ?? undefined, listener: paywallListener }));
button('paywall (no listener)', () => RevenueCatUI.presentPaywall({ displayCloseButton: true }));
button('paywall if needed (pro)', () =>
  RevenueCatUI.presentPaywallIfNeeded({ requiredEntitlementIdentifier: 'pro', listener: paywallListener }),
);
button('customer center', () => RevenueCatUI.presentCustomerCenter().then(() => 'closed'));
button('checkpoint (unknown)', () =>
  RevenueCatUI.checkpoint('purchases-tauri-tester-unknown', (result) => {
    events.push({ name: 'checkpointPassed', at: new Date().toISOString(), data: result.flow });
    void render();
  }),
);
button('code redemption (iOS)', () => Purchases.presentCodeRedemptionSheet());
button('in-app messages', () => Purchases.showInAppMessages());
button('refund (iOS)', () => Purchases.beginRefundRequestForActiveEntitlement());
button('run suite', () => suite());

void (async () => {
  await RevenueCatUI.addListener('paywallDisplayed', () => {
    events.push({ name: 'paywallDisplayed', at: new Date().toISOString(), data: null });
    void render();
  });
  await RevenueCatUI.addListener('paywallDismissed', () => {
    events.push({ name: 'paywallDismissed', at: new Date().toISOString(), data: null });
    void render();
  });
  await suite();
  steps.push({ name: 'PAYWALL_RESULT known', ok: PAYWALL_RESULT.CANCELLED === 'CANCELLED', result: null });
  await render();
})();
