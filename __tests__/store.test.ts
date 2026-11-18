// What purchases-tauri adds so that an app never branches on the platform (guest-js/store.ts): which store this
// device buys in, and configure's keys of every store.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { invoke, Channel, PurchasesCommon } = vi.hoisted(() => {
  class Channel<T> {
    onmessage: (message: T) => void = () => undefined;
  }
  const PurchasesCommon = {
    configure: vi.fn(),
    isConfigured: vi.fn(() => true),
    getInstance: vi.fn(),
  };
  return { invoke: vi.fn(), Channel, PurchasesCommon };
});
vi.mock('@tauri-apps/api/core', () => ({ invoke, Channel }));
vi.mock('@revenuecat/purchases-js-hybrid-mappings', () => ({ PurchasesCommon }));

import { apiKeyFor, getStore, Purchases } from '../crates/purchases-tauri/guest-js/index';

const apiKeys = { APP_STORE: 'appl_x', PLAY_STORE: 'goog_x', RC_BILLING: 'rcb_x' };
const platform = (name?: string) => {
  if (name) (globalThis as Record<string, unknown>).__PURCHASES_TAURI__ = { platform: name };
  else delete (globalThis as Record<string, unknown>).__PURCHASES_TAURI__;
};

beforeEach(() => {
  vi.clearAllMocks();
  invoke.mockResolvedValue(null);
});

describe('getStore', () => {
  it('is the App Store on iOS, Google Play on Android, Web Billing elsewhere', () => {
    platform('ios');
    expect(getStore()).toBe('APP_STORE');
    platform('android');
    expect(getStore()).toBe('PLAY_STORE');
    platform('desktop');
    expect(getStore()).toBe('RC_BILLING');
    platform();
    expect(getStore()).toBe('RC_BILLING');
  });
});

describe('configure with apiKeys', () => {
  it('takes the key of the store this device buys in', async () => {
    platform('ios');
    await Purchases.configure({ apiKeys, appUserID: 'u1' });
    expect(invoke).toHaveBeenCalledWith('plugin:purchases-tauri|configure', { apiKey: 'appl_x', appUserID: 'u1' });

    platform('android');
    await Purchases.configure({ apiKeys });
    expect(invoke).toHaveBeenLastCalledWith('plugin:purchases-tauri|configure', { apiKey: 'goog_x' });

    platform('desktop');
    await Purchases.configure({ apiKeys, appUserID: 'u1' });
    expect(PurchasesCommon.configure).toHaveBeenCalledWith(
      expect.objectContaining({ apiKey: 'rcb_x', appUserId: 'u1' }),
    );
  });

  it("still takes purchases-capacitor's one apiKey", async () => {
    platform('ios');
    await Purchases.configure({ apiKey: 'appl_y' });
    expect(invoke).toHaveBeenCalledWith('plugin:purchases-tauri|configure', { apiKey: 'appl_y' });
  });

  it('rejects when there is no key for this store, and apiKeyFor tells it beforehand', async () => {
    platform('android');
    expect(apiKeyFor({ APP_STORE: 'appl_x' })).toBeNull();
    await expect(Purchases.configure({ apiKeys: { APP_STORE: 'appl_x' } })).rejects.toMatchObject({
      code: 'UNAVAILABLE',
    });
    expect(invoke).not.toHaveBeenCalled();
    expect(apiKeyFor(apiKeys)).toBe('goog_x');
  });
});
