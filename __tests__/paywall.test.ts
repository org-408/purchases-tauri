// purchases-capacitor: __tests__/paywallErrorCallbacks.test.ts, and what purchases-capacitor-ui's index.ts does with the
// paywall's events, on Tauri's plugin listeners and commands (mocked here).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mock = vi.hoisted(() => {
  type Listener = (data: unknown) => void;
  const listeners = new Map<string, Listener>();
  const unregistered: string[] = [];
  const calls: [string, unknown][] = [];
  let onPresent: () => unknown = () => ({ result: 'NOT_PRESENTED' });
  const addPluginListener = vi.fn(async (_plugin: string, event: string, listener: Listener) => {
    listeners.set(event, listener);
    return {
      unregister: async () => {
        listeners.delete(event);
        unregistered.push(event);
      },
    };
  });
  const invoke = vi.fn(async (command: string, options: unknown) => {
    const name = command.replace('plugin:purchases-tauri-ui|', '');
    calls.push([name, options]);
    if (name === 'present_paywall' || name === 'present_paywall_if_needed') return onPresent();
    return null;
  });
  return {
    listeners,
    unregistered,
    calls,
    addPluginListener,
    invoke,
    present: (f: () => unknown) => {
      onPresent = f;
    },
  };
});
vi.mock('@tauri-apps/api/core', () => ({ invoke: mock.invoke, addPluginListener: mock.addPluginListener }));

import {
  PAYWALL_RESULT,
  PURCHASE_LOGIC_RESULT,
  PaywallPresentationConfiguration,
  PurchasesTauriException,
  RevenueCatUI,
} from '../crates/purchases-tauri-ui/guest-js/index';

const rawNativeError = () => ({
  code: 1,
  message: 'Purchase was cancelled.',
  readableErrorCode: 'PURCHASE_CANCELLED',
  underlyingErrorMessage: '',
});

const expectNormalized = (callback: ReturnType<typeof vi.fn>) => {
  expect(callback).toHaveBeenCalledTimes(1);
  const { error } = callback.mock.calls[0]![0];
  expect(error.code).toBe('1');
  expect(error.userInfo.readableErrorCode).toBe('PURCHASE_CANCELLED');
  expect(error.readableErrorCode).toBe('PURCHASE_CANCELLED');
  expect(error.message).toBe('Purchase was cancelled.');
  expect(error.userCancelled).toBe(true);
};

beforeEach(() => {
  (globalThis as Record<string, unknown>).__PURCHASES_TAURI_UI__ = { platform: 'ios' };
  mock.listeners.clear();
  mock.unregistered.length = 0;
  mock.calls.length = 0;
  mock.present(() => ({ result: 'NOT_PRESENTED' }));
  vi.clearAllMocks();
});

describe('paywall listener errors', () => {
  it('match the PurchasesError interface', async () => {
    mock.present(() => {
      mock.listeners.get('onPurchaseError')!({ error: rawNativeError() });
      mock.listeners.get('onRestoreError')!({ error: rawNativeError() });
      return { result: 'NOT_PRESENTED' };
    });
    const onPurchaseError = vi.fn();
    const onRestoreError = vi.fn();

    await RevenueCatUI.presentPaywall({ listener: { onPurchaseError, onRestoreError } });

    expectNormalized(onPurchaseError);
    expectNormalized(onRestoreError);
  });
});

describe('presenting a paywall', () => {
  it('passes only what the native plugin reads, and returns its result', async () => {
    mock.present(() => ({ result: PAYWALL_RESULT.PURCHASED }));
    const result = await RevenueCatUI.presentPaywall({
      displayCloseButton: true,
      presentationConfiguration: PaywallPresentationConfiguration.FULL_SCREEN,
      customVariables: { name: 'Taylor' },
    });
    expect(result).toEqual({ result: 'PURCHASED' });
    expect(mock.calls).toEqual([
      [
        'present_paywall',
        { displayCloseButton: true, customVariables: { name: 'Taylor' }, useFullScreenPresentation: true },
      ],
    ]);
    expect(mock.addPluginListener).not.toHaveBeenCalled();
  });

  it('listens for the events while the paywall is up, then stops', async () => {
    const onPurchaseCompleted = vi.fn();
    const onUrlOpened = vi.fn();
    mock.present(() => {
      mock.listeners.get('onPurchaseCompleted')!({ customerInfo: { a: 1 }, storeTransaction: { b: 2 } });
      mock.listeners.get('onUrlOpened')!({ url: 'https://example.com' });
      return { result: 'PURCHASED' };
    });
    await RevenueCatUI.presentPaywallIfNeeded({
      requiredEntitlementIdentifier: 'pro',
      listener: { onPurchaseCompleted, onUrlOpened },
    });
    expect(onPurchaseCompleted).toHaveBeenCalledWith({ customerInfo: { a: 1 }, storeTransaction: { b: 2 } });
    expect(onUrlOpened).toHaveBeenCalledWith({ url: 'https://example.com' });
    expect(mock.calls[0]).toEqual([
      'present_paywall_if_needed',
      { requiredEntitlementIdentifier: 'pro', hasPaywallListener: true, hasPurchaseLogic: false },
    ]);
    expect(mock.listeners.size).toBe(0);
    expect(mock.unregistered.sort()).toEqual(['onPurchaseCompleted', 'onPurchaseInitiated', 'onUrlOpened']);
  });

  it('resumes a purchase the page does not gate', async () => {
    mock.present(() => {
      mock.listeners.get('onPurchaseInitiated')!({ requestId: 'r1', package: { identifier: '$rc_monthly' } });
      return { result: 'PURCHASED' };
    });
    await RevenueCatUI.presentPaywall({ listener: {} });
    expect(mock.calls).toContainEqual(['resume_purchase_initiated', { requestId: 'r1', shouldProceed: true }]);
  });

  it("hands the purchase to the app's purchase logic and passes back its result", async () => {
    let resolveLogic: () => void = () => undefined;
    const done = new Promise<void>((r) => (resolveLogic = r));
    mock.present(async () => {
      mock.listeners.get('onPerformPurchaseRequest')!({ requestId: 'p1', packageBeingPurchased: { identifier: 'x' } });
      await done;
      return { result: 'PURCHASED' };
    });
    const performPurchase = vi.fn(async () => {
      setTimeout(resolveLogic, 0);
      return { result: PURCHASE_LOGIC_RESULT.ERROR, error: { code: '2', message: 'store down' } as never };
    });
    await RevenueCatUI.presentPaywall({
      purchaseLogic: { performPurchase, performRestore: async () => ({ result: PURCHASE_LOGIC_RESULT.SUCCESS }) },
    });
    expect(performPurchase).toHaveBeenCalledWith({ packageToPurchase: { identifier: 'x' } });
    expect(mock.calls).toContainEqual([
      'resume_purchase_logic_purchase',
      { requestId: 'p1', result: 'ERROR', error: { code: '2', message: 'store down' } },
    ]);
  });

  it('rejects an unknown presentation style before calling the plugin', async () => {
    await expect(
      RevenueCatUI.presentPaywall({ presentationConfiguration: { ios: 'POPOVER' as never } }),
    ).rejects.toThrow(/Invalid presentationConfiguration.ios/);
    expect(mock.calls).toEqual([]);
  });

  it("turns the plugin's rejections into the exception", async () => {
    mock.present(() => {
      throw { code: 'PAYWALL_ERROR', message: 'A paywall presentation is already in progress' };
    });
    const error = await RevenueCatUI.presentPaywall().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PurchasesTauriException);
    expect(error).toMatchObject({ code: 'PAYWALL_ERROR', message: 'A paywall presentation is already in progress' });
  });
});

describe('the other methods', () => {
  it('presents the Customer Center', async () => {
    await expect(RevenueCatUI.presentCustomerCenter()).resolves.toBeUndefined();
    expect(mock.calls).toEqual([['present_customer_center', {}]]);
  });

  it('listens for paywallDisplayed and paywallDismissed, and removes them all', async () => {
    const shown = vi.fn();
    const handle = await RevenueCatUI.addListener('paywallDisplayed', shown);
    await RevenueCatUI.addListener('paywallDismissed', vi.fn());
    mock.listeners.get('paywallDisplayed')!({});
    expect(shown).toHaveBeenCalledTimes(1);
    await handle.remove();
    expect(mock.unregistered).toEqual(['paywallDisplayed']);
    await RevenueCatUI.removeAllListeners();
    expect(mock.unregistered).toEqual(['paywallDisplayed', 'paywallDismissed']);
  });

  it('rejects setMockWebResults on iOS and Android, as Capacitor does for a method it does not register', async () => {
    await expect(RevenueCatUI.setMockWebResults!({ shouldMockWebResults: true })).rejects.toMatchObject({
      code: 'UNIMPLEMENTED',
    });
  });

  it('mocks on the web stand-in when asked', async () => {
    (globalThis as Record<string, unknown>).__PURCHASES_TAURI_UI__ = undefined;
    await expect(RevenueCatUI.presentPaywall()).rejects.toBe('RevenueCatUI is not supported on web platforms.');
    await RevenueCatUI.setMockWebResults!({ shouldMockWebResults: true });
    await expect(RevenueCatUI.presentPaywall()).resolves.toEqual({ result: PAYWALL_RESULT.NOT_PRESENTED });
    expect(mock.invoke).not.toHaveBeenCalled();
  });
});
