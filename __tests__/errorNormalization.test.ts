// purchases-capacitor: __tests__/errorNormalization.test.ts. Capacitor's rejection (CapacitorException) is what the
// Rust side rejects with: { code, message, data }.
import type { PurchasesError } from '@revenuecat/purchases-typescript-internal-esm';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { invoke, Channel } = vi.hoisted(() => {
  class Channel<T> {
    onmessage: (message: T) => void = () => undefined;
  }
  return { invoke: vi.fn(), Channel };
});
vi.mock('@tauri-apps/api/core', () => ({ invoke, Channel }));

import { Purchases, PurchasesTauriException } from '../crates/purchases-tauri/guest-js/index';

const info = {
  code: 11,
  message: 'There was a credentials issue.',
  readableErrorCode: 'InvalidCredentialsError',
  readable_error_code: 'InvalidCredentialsError',
  underlyingErrorMessage: 'Invalid API Key.',
};

// What the Rust side rejects with for the store's error (src/error.rs)
const rejection = () => ({ code: '11', message: 'There was a credentials issue.', data: { ...info } });

const answers: Record<string, unknown> = {};
const failures: Record<string, unknown> = {};

beforeEach(() => {
  (globalThis as Record<string, unknown>).__PURCHASES_TAURI__ = { platform: 'ios' };
  invoke.mockReset();
  invoke.mockImplementation(async (command: string) => {
    const name = command.replace('plugin:purchases-tauri|', '');
    if (name in failures) throw failures[name];
    return name in answers ? answers[name] : null;
  });
  for (const key of Object.keys(answers)) delete answers[key];
  for (const key of Object.keys(failures)) delete failures[key];
  failures.log_in = rejection();
  answers.get_customer_info = { customerInfo: { activeSubscriptions: [] } };
});

describe('errors surfaced by the Purchases plugin', () => {
  it('matches the PurchasesError interface', async () => {
    const error: PurchasesError = await Purchases.logIn({ appUserID: 'abc' }).catch((caught: any) => caught);

    expect(error.code).toBe('11');
    expect(error.message).toBe('There was a credentials issue.');
    expect(error.readableErrorCode).toBe('InvalidCredentialsError');
    expect(error.underlyingErrorMessage).toBe('Invalid API Key.');
    expect(error.userInfo.readableErrorCode).toBe('InvalidCredentialsError');
    expect(error.userCancelled).toBe(false);
  });

  it('is still a real Error', async () => {
    const error = await Purchases.logIn({ appUserID: 'abc' }).catch((caught: any) => caught);

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(PurchasesTauriException);
    expect(typeof error.stack).toBe('string');
  });

  it('exposes exactly the documented properties', async () => {
    const error = await Purchases.logIn({ appUserID: 'abc' }).catch((caught: any) => caught);

    const { ...ownProperties } = error as object;
    expect(ownProperties).toEqual({
      code: '11',
      data: info,
      userInfo: info,
      readableErrorCode: 'InvalidCredentialsError',
      underlyingErrorMessage: 'Invalid API Key.',
      userCancelled: false,
    });
    expect((error as Error).message).toBe('There was a credentials issue.');
  });

  it('tells a cancelled purchase from a failed one', async () => {
    failures.purchase_package = {
      code: '1',
      message: 'Purchase was cancelled.',
      data: {
        code: 1,
        message: 'Purchase was cancelled.',
        readableErrorCode: 'PurchaseCancelledError',
        userCancelled: true,
      },
    };
    const error = await Purchases.purchasePackage({ aPackage: {} as never }).catch((caught: any) => caught);
    expect(error.userCancelled).toBe(true);
    expect(error.readableErrorCode).toBe('PurchaseCancelledError');
  });

  it("leaves the plugin's own rejections as they are", async () => {
    failures.purchase_subscription_option = {
      code: 'UNIMPLEMENTED',
      message: 'This functionality is not available in iOS',
    };
    failures.get_offerings = { message: 'Purchases must be configured before calling this function' };
    const unimplemented = await Purchases.purchaseSubscriptionOption({} as never).catch((caught: any) => caught);
    expect(unimplemented).toBeInstanceOf(PurchasesTauriException);
    expect(unimplemented.code).toBe('UNIMPLEMENTED');
    expect(unimplemented.userInfo).toBeUndefined();
    const notConfigured = await Purchases.getOfferings().catch((caught: any) => caught);
    expect(notConfigured.message).toBe('Purchases must be configured before calling this function');
    expect(notConfigured.code).toBeUndefined();
  });

  it("turns Tauri's own rejections (a message) into the exception", async () => {
    failures.get_storefront = 'Command plugin:purchases-tauri|get_storefront not allowed by ACL';
    const error = await Purchases.getStorefront().catch((caught: any) => caught);
    expect(error).toBeInstanceOf(PurchasesTauriException);
    expect(error.message).toContain('not allowed by ACL');
  });

  it('leaves successful calls alone', async () => {
    await expect(Purchases.getCustomerInfo()).resolves.toEqual({ customerInfo: { activeSubscriptions: [] } });
  });

  it('passes the options to the command as the page gave them', async () => {
    await Purchases.setAttributes({ band: 'blue', removed: null });
    expect(invoke).toHaveBeenCalledWith('plugin:purchases-tauri|set_attributes', { band: 'blue', removed: null });
    await Purchases.getOfferings();
    expect(invoke).toHaveBeenLastCalledWith('plugin:purchases-tauri|get_offerings', {});
  });

  it('resolves undefined for "nothing", except the offering for a placement (null)', async () => {
    await expect(Purchases.setLogLevel({ level: 'DEBUG' as never })).resolves.toBeUndefined();
    await expect(Purchases.getCurrentOfferingForPlacement({ placementIdentifier: 'none' })).resolves.toBeNull();
  });

  it('keeps the name of each method', () => {
    expect(Purchases.logIn.name).toBe('logIn');
  });

  it('still maps the offering for trackCustomPaywallImpression', async () => {
    await Purchases.trackCustomPaywallImpression({
      paywallId: 'pw',
      offering: {
        identifier: 'default',
        availablePackages: [{ presentedOfferingContext: { offeringIdentifier: 'default' } }],
      } as never,
    });

    expect(invoke).toHaveBeenCalledWith('plugin:purchases-tauri|track_custom_paywall_impression', {
      paywallId: 'pw',
      offeringId: 'default',
      presentedOfferingContext: { offeringIdentifier: 'default' },
    });
  });
});

describe('callbacks travel on channels', () => {
  it('calls the customer info listener with what the plugin sends, and returns its id', async () => {
    answers.add_customer_info_update_listener = { callbackId: '7' };
    const listener = vi.fn();
    const id = await Purchases.addCustomerInfoUpdateListener(listener);
    expect(id).toBe('7');
    const [command, args] = invoke.mock.calls.at(-1)!;
    expect(command).toBe('plugin:purchases-tauri|add_customer_info_update_listener');
    expect(args.handler).toBeInstanceOf(Channel);
    args.handler.onmessage({ originalAppUserId: 'abc' });
    expect(listener).toHaveBeenCalledWith({ originalAppUserId: 'abc' });
  });

  it('calls the log handler with the level and the message', async () => {
    const handler = vi.fn();
    await Purchases.setLogHandler(handler);
    const [command, args] = invoke.mock.calls.at(-1)!;
    expect(command).toBe('plugin:purchases-tauri|set_log_handler');
    args.handler.onmessage({ logLevel: 'DEBUG', message: 'hello' });
    expect(handler).toHaveBeenCalledWith('DEBUG', 'hello');
  });
});

describe('errors delivered in a resolved web redemption result', () => {
  const webPurchaseRedemption = { redemptionLink: 'https://pay.rev.cat/redeem/abc' };

  it('match the PurchasesError interface', async () => {
    answers.redeem_web_purchase = {
      result: 'ERROR',
      error: {
        code: 1,
        message: 'Purchase was cancelled.',
        readableErrorCode: 'PURCHASE_CANCELLED',
        underlyingErrorMessage: '',
      },
    };

    const result = await Purchases.redeemWebPurchase({ webPurchaseRedemption });

    const error = (result as unknown as { error: PurchasesError }).error;
    expect(error.code).toBe('1');
    expect(error.userInfo.readableErrorCode).toBe('PURCHASE_CANCELLED');
    expect(error.readableErrorCode).toBe('PURCHASE_CANCELLED');
    expect(error.message).toBe('Purchase was cancelled.');
    expect(error.userCancelled).toBe(true);
  });

  it('leave results without an error alone', async () => {
    answers.redeem_web_purchase = { result: 'EXPIRED', obfuscatedEmail: 'a***@example.com' };

    await expect(Purchases.redeemWebPurchase({ webPurchaseRedemption })).resolves.toEqual({
      result: 'EXPIRED',
      obfuscatedEmail: 'a***@example.com',
    });
  });
});

describe('off iOS and Android, the web stand-in answers', () => {
  it('rejects as purchases-capacitor does on the web, and mocks when asked', async () => {
    (globalThis as Record<string, unknown>).__PURCHASES_TAURI__ = { platform: 'desktop' };
    await expect(Purchases.getOfferings()).rejects.toBe('Web not supported in this plugin.');
    await Purchases.setMockWebResults({ shouldMockWebResults: true });
    const { customerInfo } = await Purchases.getCustomerInfo();
    expect(customerInfo.originalAppUserId).toBeTypeOf('string');
    expect(invoke).not.toHaveBeenCalled();
    await Purchases.setMockWebResults({ shouldMockWebResults: false });
  });
});

describe('the marked rejection', () => {
  it('has one key in Rust, Swift and Kotlin', () => {
    const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8');
    const key = '__purchasesTauriStoreError';
    for (const crate of ['purchases-tauri', 'purchases-tauri-ui']) {
      expect(read(`crates/${crate}/src/error.rs`)).toContain(`pub const REJECTION_KEY: &str = "${key}";`);
    }
    for (const file of [
      'crates/purchases-tauri/ios/Sources/PurchasesTauri/PluginCall.swift',
      'crates/purchases-tauri-ui/ios/Sources/PurchasesTauriUI/PluginCall.swift',
    ]) {
      expect(read(file)).toContain(`static let rejectionKey = "${key}"`);
    }
    for (const file of [
      'crates/purchases-tauri/android/src/main/java/com/org408/purchases/tauri/PluginCall.kt',
      'crates/purchases-tauri-ui/android/src/main/java/com/org408/purchases/tauri/ui/PluginCall.kt',
    ]) {
      expect(read(file)).toContain(`const val REJECTION_KEY = "${key}"`);
    }
  });
});
