// purchases-capacitor: __tests__/checkpoints.test.ts. Capacitor's native plugin is the plugin's Tauri commands and
// Tauri's plugin listeners (both mocked here).
import { beforeEach, expect, it, vi } from 'vitest';

type CheckpointEvent = { callId: string; result: unknown };
type CheckpointListener = (event: CheckpointEvent) => void;

const mock = vi.hoisted(() => {
  const listeners = new Set<(event: { callId: string; result: unknown }) => void>();
  const remove = vi.fn(async () => undefined);
  const checkpoint = vi.fn(async (_options: { callId: string }) => undefined);
  const addPluginListener = vi.fn(
    async (_plugin: string, _event: string, listener: (event: { callId: string; result: unknown }) => void) => {
      listeners.add(listener);
      return {
        unregister: async () => {
          listeners.delete(listener);
          await remove();
        },
      };
    },
  );
  const invoke = vi.fn(async (command: string, options: { callId: string }) => {
    if (command === 'plugin:purchases-tauri-ui|checkpoint') return checkpoint(options);
    return null;
  });
  return { listeners, remove, checkpoint, addPluginListener, invoke };
});
vi.mock('@tauri-apps/api/core', () => ({ invoke: mock.invoke, addPluginListener: mock.addPluginListener }));

import {
  FLOW_PRESENTATION_MODE,
  PAYWALL_PRESENTATION_RESULT,
  RevenueCatUI,
  hasEntitlement,
} from '../crates/purchases-tauri-ui/guest-js/index';

let mockPlatform: string | undefined = 'ios';
const result = { customer: { originalAppUserId: 'user' }, flow: null };
const callId = (index = 0) => mock.checkpoint.mock.calls[index]![0].callId;
const emit = (id: string) =>
  [...mock.listeners].forEach((listener: CheckpointListener) => listener({ callId: id, result }));

beforeEach(() => {
  mockPlatform = 'ios';
  mock.listeners.clear();
  vi.clearAllMocks();
});

Object.defineProperty(globalThis, '__PURCHASES_TAURI_UI__', {
  get: () => (mockPlatform === undefined ? undefined : { platform: mockPlatform }),
  configurable: true,
});

it('passes primitive custom variables and the requested presentation mode', async () => {
  const remove = await RevenueCatUI.checkpoint('upgrade', vi.fn(), {
    customVariables: { name: 'Taylor', level: 12, premium: false },
    presentationMode: FLOW_PRESENTATION_MODE.MODAL_FULL_SCREEN,
  });
  expect(mock.checkpoint).toHaveBeenCalledWith({
    identifier: 'upgrade',
    customVariables: { name: 'Taylor', level: 12, premium: false },
    presentationMode: 'MODAL_FULL_SCREEN',
    hasErrorDialogFactory: false,
    useCustomPresenter: false,
    callId: expect.any(String),
  });
  expect(mock.addPluginListener).toHaveBeenCalledWith('purchases-tauri-ui', 'checkpointPassed', expect.any(Function));
  await remove();
});

it('routes each result once and detaches before invoking app code', async () => {
  const first = vi.fn(() => {
    expect(mock.listeners.size).toBe(1);
  });
  const second = vi.fn();
  await RevenueCatUI.checkpoint('first', first);
  await RevenueCatUI.checkpoint('second', second);
  expect(mock.checkpoint.mock.calls[0]![0]).toEqual({
    identifier: 'first',
    presentationMode: 'DEFAULT',
    hasErrorDialogFactory: false,
    useCustomPresenter: false,
    callId: expect.any(String),
  });
  expect(callId(0)).not.toBe(callId(1));
  emit('unrelated');
  expect(first).not.toHaveBeenCalled();
  emit(callId());
  emit(callId());
  expect(first).toHaveBeenCalledTimes(1);
  expect(first).toHaveBeenCalledWith(result);
  expect(second).not.toHaveBeenCalled();
  emit(callId(1));
  expect(second).toHaveBeenCalledWith(result);
  expect(mock.listeners.size).toBe(0);
});

it('can detach repeatedly and ignores late native results', async () => {
  const onPassed = vi.fn();
  const remove = await RevenueCatUI.checkpoint('upgrade', onPassed);
  await remove();
  await remove();
  emit(callId());
  expect(onPassed).not.toHaveBeenCalled();
  expect(mock.listeners.size).toBe(0);
  expect(mock.remove).toHaveBeenCalledTimes(1);
});

it('installs the listener before native can immediately pass a checkpoint', async () => {
  mock.checkpoint.mockImplementationOnce(async ({ callId }) => {
    emit(callId);
  });
  const onPassed = vi.fn();
  await RevenueCatUI.checkpoint('no-matching-rule', onPassed);
  expect(onPassed).toHaveBeenCalledWith(result);
  expect(mock.listeners.size).toBe(0);
});

it('does not invoke onPassed without a native pass event', async () => {
  const onPassed = vi.fn();
  const remove = await RevenueCatUI.checkpoint('upgrade', onPassed);
  expect(onPassed).not.toHaveBeenCalled();
  await remove();
});

it('cleans up the listener when native setup rejects', async () => {
  // what the Rust side rejects with
  mock.checkpoint.mockRejectedValueOnce({ code: 'NOT_CONFIGURED', message: 'Configure Purchases first' });
  await expect(RevenueCatUI.checkpoint('upgrade', vi.fn())).rejects.toThrow('Configure Purchases first');
  expect(mock.listeners.size).toBe(0);
});

it('does not start native code if registering the listener fails', async () => {
  mock.addPluginListener.mockRejectedValueOnce(new Error('registration failed'));
  await expect(RevenueCatUI.checkpoint('upgrade', vi.fn())).rejects.toThrow('registration failed');
  expect(mock.checkpoint).not.toHaveBeenCalled();
});

it('cleans up even when the app callback throws', async () => {
  await RevenueCatUI.checkpoint('upgrade', () => {
    throw new Error('app error');
  });
  expect(() => emit(callId())).toThrow('app error');
  expect(mock.listeners.size).toBe(0);
  emit(callId());
});

it.each(['desktop', undefined])('rejects unsupported %s without registering listeners', async (platform) => {
  mockPlatform = platform;
  await expect(RevenueCatUI.checkpoint('upgrade', vi.fn())).rejects.toThrow(/native iOS or Android/);
  expect(mock.addPluginListener).not.toHaveBeenCalled();
  expect(mock.checkpoint).not.toHaveBeenCalled();
});

it('rejects checkpoints in the web implementation even with mock results enabled', async () => {
  const { RevenueCatUIWeb } = await import('../crates/purchases-tauri-ui/guest-js/web');
  const web = new RevenueCatUIWeb();
  await web.setMockWebResults({ shouldMockWebResults: true });
  const onPassed = vi.fn();
  await expect(web.checkpoint('upgrade', onPassed)).rejects.toThrow(/native iOS or Android/);
  expect(onPassed).not.toHaveBeenCalled();
});

it('starts checkpoints on Android', async () => {
  mockPlatform = 'android';
  const remove = await RevenueCatUI.checkpoint('upgrade', vi.fn());
  expect(mock.checkpoint).toHaveBeenCalledTimes(1);
  await remove();
});

const invoked = (command: string) =>
  mock.invoke.mock.calls
    .filter(([name]) => name === `plugin:purchases-tauri-ui|${command}`)
    .map(([, options]) => options);
const emitTo = (event: string, data: unknown) =>
  mock.addPluginListener.mock.calls
    .filter(([, name]) => name === event)
    .forEach(([, , listener]) => (listener as (event: unknown) => void)(data));

it('tells native about the presenter and error dialog factory, and routes their requests', async () => {
  const presenter = vi.fn((_params: unknown, completion: (r: PAYWALL_PRESENTATION_RESULT) => void) =>
    completion(PAYWALL_PRESENTATION_RESULT.CONTINUED),
  );
  const factory = vi.fn(() => ({ type: 'show' as const, dialog: { message: 'Try again', primaryButtonTitle: 'OK' } }));
  const remove = await RevenueCatUI.checkpoint('upgrade', vi.fn(), {
    paywallPresenter: presenter,
    errorDialogFactory: factory,
  });
  expect(mock.checkpoint.mock.calls[0]![0]).toMatchObject({ hasErrorDialogFactory: true, useCustomPresenter: true });
  const id = callId();
  emitTo('checkpointPaywallPresentation', { callId: id, requestId: 'p1', params: { checkpointIdentifier: 'upgrade' } });
  expect(presenter).toHaveBeenCalledWith(
    { checkpointIdentifier: 'upgrade', customVariables: {} },
    expect.any(Function),
  );
  expect(invoked('complete_paywall_presentation')).toEqual([{ requestId: 'p1', result: 'CONTINUED' }]);
  emitTo('checkpointErrorDialogRequested', { callId: id, requestId: 'e1', error: { kind: 'flowActionFailed' } });
  await vi.waitFor(() =>
    expect(invoked('resolve_error_dialog')).toEqual([
      { requestId: 'e1', type: 'show', message: 'Try again', buttonTitle: 'OK' },
    ]),
  );
  await remove();
  expect(invoked('detach_paywall_presenter')).toEqual([{ callId: id, activeRequestId: null }]);
  expect(invoked('detach_error_dialog_factory')).toEqual([{ callId: id }]);
});

it('uses the app-wide presenter and factory, and lets a call override them', async () => {
  const globalPresenter = vi.fn();
  RevenueCatUI.setPaywallPresenter(globalPresenter);
  RevenueCatUI.setErrorDialogFactory(() => ({ type: 'suppress' }));
  await RevenueCatUI.checkpoint('a', vi.fn());
  expect(mock.checkpoint.mock.calls[0]![0]).toMatchObject({ hasErrorDialogFactory: true, useCustomPresenter: true });
  await RevenueCatUI.checkpoint('b', vi.fn(), { paywallPresenter: null });
  expect(mock.checkpoint.mock.calls[1]![0]).toMatchObject({ hasErrorDialogFactory: true, useCustomPresenter: false });
  RevenueCatUI.setPaywallPresenter(null);
  RevenueCatUI.setErrorDialogFactory(null);
  await RevenueCatUI.checkpoint('c', vi.fn());
  expect(mock.checkpoint.mock.calls[2]![0]).toMatchObject({ hasErrorDialogFactory: false, useCustomPresenter: false });
});

it('uses the default error dialog when the factory throws or returns an invalid outcome', async () => {
  await RevenueCatUI.checkpoint('upgrade', vi.fn(), {
    errorDialogFactory: () => {
      throw new Error('boom');
    },
  });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  emitTo('checkpointErrorDialogRequested', { callId: callId(), requestId: 'e1', error: {} });
  await vi.waitFor(() => expect(invoked('resolve_error_dialog')).toEqual([{ requestId: 'e1', type: 'useDefault' }]));
  warn.mockRestore();
});

it('reports NAVIGATED_BACK when the presenter throws', async () => {
  await RevenueCatUI.checkpoint('upgrade', vi.fn(), {
    paywallPresenter: () => {
      throw new Error('boom');
    },
  });
  emitTo('checkpointPaywallPresentation', { callId: callId(), requestId: 'p1', params: {} });
  expect(invoked('complete_paywall_presentation')).toEqual([{ requestId: 'p1', result: 'NAVIGATED_BACK' }]);
});

it('hasEntitlement reads the active entitlements of the snapshot, case-sensitively', () => {
  const checkpointResult = { flow: null, customer: { entitlements: { active: { pro: {} } } } } as never;
  expect(hasEntitlement(checkpointResult, 'pro')).toBe(true);
  expect(hasEntitlement(checkpointResult, 'Pro')).toBe(false);
  expect(hasEntitlement(checkpointResult, 'toString')).toBe(false);
});
