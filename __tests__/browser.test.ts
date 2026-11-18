// The browser module (guest-js/browser.ts): what answers off iOS and Android, as react-native-purchases' browser mode.
// RevenueCat's shared web layer (purchases-js-hybrid-mappings) is replaced with a stand-in that answers its JSON.
import type { PurchasesError } from '@revenuecat/purchases-typescript-internal-esm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { invoke, Channel, common, PurchasesCommon } = vi.hoisted(() => {
  class Channel<T> {
    onmessage: (message: T) => void = () => undefined;
  }
  const common = {
    getOfferings: vi.fn(),
    getCurrentOfferingForPlacement: vi.fn(),
    getCustomerInfo: vi.fn(),
    logIn: vi.fn(),
    logOut: vi.fn(),
    purchasePackage: vi.fn(),
    getAppUserId: vi.fn(() => 'user-1'),
    isAnonymous: vi.fn(() => false),
    setEmail: vi.fn(async () => undefined),
    setAttributes: vi.fn(async () => undefined),
    setPhoneNumber: vi.fn(async () => undefined),
    setDisplayName: vi.fn(async () => undefined),
    getVirtualCurrencies: vi.fn(),
    invalidateVirtualCurrenciesCache: vi.fn(),
    getCachedVirtualCurrencies: vi.fn(() => null),
  };
  let configured = false;
  const PurchasesCommon = {
    configure: vi.fn(() => {
      configured = true;
    }),
    isConfigured: vi.fn(() => configured),
    getInstance: vi.fn(() => common),
    setLogLevel: vi.fn(),
    setLogHandler: vi.fn(),
    setProxyUrl: vi.fn(),
    reset: () => {
      configured = false;
    },
  };
  return { invoke: vi.fn(), Channel, common, PurchasesCommon };
});
vi.mock('@tauri-apps/api/core', () => ({ invoke, Channel }));
vi.mock('@revenuecat/purchases-js-hybrid-mappings', () => ({ PurchasesCommon }));

import { Purchases } from '../crates/purchases-tauri/guest-js/index';

const customerInfo = {
  originalAppUserId: 'user-1',
  entitlements: { all: {}, active: {}, verification: 'NOT_REQUESTED' },
  activeSubscriptions: [],
  managementURL: 'https://pay.rev.cat/manage',
};
const monthly = {
  identifier: '$rc_monthly',
  packageType: 'MONTHLY',
  product: { identifier: 'basic_monthly', subscriptionOptions: null },
  presentedOfferingContext: { offeringIdentifier: 'default', placementIdentifier: null, targetingContext: null },
};
const offerings = {
  all: { default: { identifier: 'default', serverDescription: 'Default', availablePackages: [monthly] } },
  current: { identifier: 'default', serverDescription: 'Default', availablePackages: [monthly] },
};
const purchaseResult = {
  productIdentifier: 'basic_monthly',
  customerInfo,
  transaction: { transactionIdentifier: 't1', productIdentifier: 'basic_monthly', purchaseDate: '2026-11-18' },
};

beforeEach(async () => {
  delete (globalThis as Record<string, unknown>).__PURCHASES_TAURI__;
  vi.clearAllMocks();
  PurchasesCommon.reset();
  common.getOfferings.mockResolvedValue(offerings);
  common.getCustomerInfo.mockResolvedValue(customerInfo);
  common.logIn.mockResolvedValue({ customerInfo, created: false });
  common.purchasePackage.mockResolvedValue(purchaseResult);
  await Purchases.setMockWebResults({ shouldMockWebResults: false });
  await Purchases.overridePreferredUILocale({ locale: null });
});

describe('off iOS and Android (a PC, a browser)', () => {
  it('configures the shared web layer with the flavor tauri, and never calls the native plugin', async () => {
    await Purchases.configure({ apiKey: 'rcb_sb_key', appUserID: 'user-1' });

    expect(PurchasesCommon.configure).toHaveBeenCalledWith({
      apiKey: 'rcb_sb_key',
      appUserId: 'user-1',
      flavor: 'tauri',
      flavorVersion: expect.stringMatching(/^\d+\.\d+\.\d+$/),
    });
    expect(invoke).not.toHaveBeenCalled();
  });

  it('answers offerings, customer info and log in with the same shapes as the native plugin', async () => {
    await Purchases.configure({ apiKey: 'rcb_sb_key' });

    await expect(Purchases.getOfferings()).resolves.toEqual(offerings);
    await expect(Purchases.getCustomerInfo()).resolves.toEqual({ customerInfo });
    await expect(Purchases.logIn({ appUserID: 'user-1' })).resolves.toEqual({ customerInfo, created: false });
    await expect(Purchases.getAppUserID()).resolves.toEqual({ appUserID: 'user-1' });
    await expect(Purchases.isConfigured()).resolves.toEqual({ isConfigured: true });
  });

  it('restores by reading the customer again (the web has no store record)', async () => {
    await Purchases.configure({ apiKey: 'rcb_sb_key' });

    await expect(Purchases.restorePurchases()).resolves.toEqual({ customerInfo });
    expect(common.getCustomerInfo).toHaveBeenCalledTimes(1);
  });

  it('buys a package, with the language and email the app set', async () => {
    await Purchases.configure({ apiKey: 'rcb_sb_key', appUserID: 'user-1' });
    await Purchases.overridePreferredUILocale({ locale: 'ja' });
    await Purchases.setEmail({ email: 'writer@example.com' });

    await expect(Purchases.purchasePackage({ aPackage: monthly as never })).resolves.toEqual(purchaseResult);
    expect(common.setEmail).toHaveBeenCalledWith('writer@example.com');
    expect(common.purchasePackage).toHaveBeenCalledWith({
      packageIdentifier: '$rc_monthly',
      presentedOfferingContext: monthly.presentedOfferingContext,
      optionIdentifier: undefined,
      customerEmail: 'writer@example.com',
      selectedLocale: 'ja',
    });
  });

  it('buys a subscription option through its package (React Native rejects it)', async () => {
    await Purchases.configure({ apiKey: 'rcb_sb_key' });
    const option = {
      id: 'base-monthly',
      productId: 'basic_monthly',
      presentedOfferingContext: monthly.presentedOfferingContext,
    };

    await expect(Purchases.purchaseSubscriptionOption({ subscriptionOption: option as never })).resolves.toEqual(
      purchaseResult,
    );
    expect(common.purchasePackage).toHaveBeenCalledWith(
      expect.objectContaining({ packageIdentifier: '$rc_monthly', optionIdentifier: 'base-monthly' }),
    );
  });

  it("passes the shared layer's errors on as PurchasesError (cancelled is code 1)", async () => {
    await Purchases.configure({ apiKey: 'rcb_sb_key' });
    common.purchasePackage.mockRejectedValue({
      code: '1',
      message: 'Purchase was cancelled.',
      underlyingErrorMessage: '',
      userCancelled: true,
      info: {},
    });

    const error = (await Purchases.purchasePackage({ aPackage: monthly as never }).then(
      () => null,
      (caught: unknown) => caught,
    )) as PurchasesError;
    expect(error.code).toBe('1');
    expect(error.userCancelled).toBe(true);
  });

  it('rejects the methods that have no meaning on the web', async () => {
    await Purchases.configure({ apiKey: 'rcb_sb_key' });

    await expect(Purchases.syncPurchases()).rejects.toMatchObject({ code: 'UNIMPLEMENTED' });
    await expect(Purchases.getStorefront()).rejects.toMatchObject({ code: 'UNIMPLEMENTED' });
    await expect(Purchases.canMakePayments()).resolves.toEqual({ canMakePayments: true });
  });

  it('asks to configure first', async () => {
    await expect(Purchases.getOfferings()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('answers with the stand-in while setMockWebResults is on (for UI tests)', async () => {
    await Purchases.setMockWebResults({ shouldMockWebResults: true });

    await expect(Purchases.getOfferings()).resolves.toEqual({ all: {}, current: null });
    expect(common.getOfferings).not.toHaveBeenCalled();
  });
});

describe('on iOS and Android', () => {
  it('calls the native plugin, not the shared web layer', async () => {
    (globalThis as Record<string, unknown>).__PURCHASES_TAURI__ = { platform: 'android' };
    invoke.mockResolvedValue(offerings);

    await expect(Purchases.getOfferings()).resolves.toEqual(offerings);
    expect(invoke).toHaveBeenCalledWith('plugin:purchases-tauri|get_offerings', {});
    expect(common.getOfferings).not.toHaveBeenCalled();
  });
});
