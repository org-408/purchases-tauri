// purchases-capacitor-ui: ios/Sources/RevenuecatPurchasesCapacitorUI/Checkpoints.swift
import Foundation
import PurchasesHybridCommonUI
import Tauri

private let paywallPresentationEvent = "checkpointPaywallPresentation"
private let errorDialogRequestedEvent = "checkpointErrorDialogRequested"

extension RevenueCatUIPlugin {
    @objc public func checkpoint(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        DispatchQueue.main.async { [weak self] in
            guard let self else {
                call.reject("Plugin instance was deallocated", "CHECKPOINT_ERROR")
                return
            }
            guard let identifier = call.getString("identifier"),
                  let callId = call.getString("callId") else {
                call.reject("Missing checkpoint identifier or callId", "BAD_ARGS")
                return
            }
#if targetEnvironment(macCatalyst)
            call.reject("Checkpoints require iOS", "UNSUPPORTED_PLATFORM")
            return
#else
            // Capacitor answers these requests itself when no listener is left (hasListeners). Tauri's plugin does not
            // tell, so a request is sent while the call that asked for the presenter / factory is attached
            // (guest-js/index.ts registers the listeners for exactly those calls, and detaches them with the call).
            let useCustomPresenter = call.getBool("useCustomPresenter") == true
            let hasErrorDialogFactory = call.getBool("hasErrorDialogFactory") == true
            self.attachCheckpoint(callId: callId, presenter: useCustomPresenter, errorDialogFactory: hasErrorDialogFactory)
            let onPaywallPresentationRequested: ((String, [String: Any]) -> Void)? =
                useCustomPresenter ? { [weak self] requestId, params in
                    guard let self, self.isCheckpointAttached(callId: callId, presenter: true) else {
                        Task { @MainActor in
                            CheckpointProxy.completePaywallPresentation(requestId: requestId, result: "NAVIGATED_BACK")
                        }
                        return
                    }
                    self.notifyListeners(paywallPresentationEvent,
                                         data: ["callId": callId, "requestId": requestId, "params": params])
                } : nil
            let onErrorDialogRequested: ((String, [String: Any]) -> Void)? =
                hasErrorDialogFactory ? { [weak self] requestId, error in
                    guard let self, self.isCheckpointAttached(callId: callId, presenter: false) else {
                        Task { @MainActor in
                            CheckpointProxy.resolveErrorDialog(requestId: requestId, outcome: ["type": "useDefault"])
                        }
                        return
                    }
                    self.notifyListeners(errorDialogRequestedEvent,
                                         data: ["callId": callId, "requestId": requestId, "error": error])
                } : nil
            var setupFailed = false
            CheckpointProxy.present(
                identifier: identifier,
                callId: callId,
                customVariables: call.getObject("customVariables"),
                presentationMode: call.getString("presentationMode"),
                onPassed: { [weak self] result in
                    // The page removes its listeners when the checkpoint passes
                    self?.detachCheckpointCall(callId: callId, presenter: true, errorDialogFactory: true)
                    self?.notifyListeners("checkpointPassed", data: ["callId": callId, "result": result])
                },
                onError: { code, message in
                    setupFailed = true
                    call.reject(message, code)
                },
                onPaywallPresentationRequested: onPaywallPresentationRequested,
                onErrorDialogRequested: onErrorDialogRequested
            )
            // PHC reports startup failures synchronously. Passing the checkpoint is a separate event.
            if !setupFailed { call.resolve() } else { self.detachCheckpointCall(callId: callId, presenter: true, errorDialogFactory: true) }
#endif
        }
    }

    @objc public func completePaywallPresentation(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard let requestId = call.getString("requestId") else {
            call.reject("Missing requestId", "BAD_ARGS")
            return
        }
        let result = call.getString("result") ?? "NAVIGATED_BACK"
        Task { @MainActor in
            CheckpointProxy.completePaywallPresentation(requestId: requestId, result: result)
            call.resolve()
        }
    }

    @objc public func resolveErrorDialog(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard let requestId = call.getString("requestId") else {
            call.reject("Missing requestId", "BAD_ARGS")
            return
        }
        var outcome: [String: Any] = ["type": call.getString("type") ?? "useDefault"]
        if let message = call.getString("message"), let buttonTitle = call.getString("buttonTitle") {
            outcome["dialog"] = ["message": message, "buttonTitle": buttonTitle]
        }
        let resolvedOutcome = outcome
        Task { @MainActor in
            CheckpointProxy.resolveErrorDialog(requestId: requestId, outcome: resolvedOutcome)
            call.resolve()
        }
    }

    @objc public func detachPaywallPresenter(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard let callId = call.getString("callId") else {
            call.reject("Missing callId", "BAD_ARGS")
            return
        }
        let activeRequestId = call.getString("activeRequestId")
        detachCheckpointCall(callId: callId, presenter: true)
        Task { @MainActor in
            CheckpointProxy.detachCheckpoint(callId: callId, activePaywallRequestId: activeRequestId)
            call.resolve()
        }
    }

    @objc public func detachErrorDialogFactory(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard let callId = call.getString("callId") else {
            call.reject("Missing callId", "BAD_ARGS")
            return
        }
        detachCheckpointCall(callId: callId, errorDialogFactory: true)
        Task { @MainActor in
            CheckpointProxy.cancelErrorDialogs(callId: callId)
            call.resolve()
        }
    }
}

extension RevenueCatUIPlugin {
    func attachCheckpoint(callId: String, presenter: Bool, errorDialogFactory: Bool) {
        attachedLock.lock()
        defer { attachedLock.unlock() }
        if presenter { attachedPresenters.insert(callId) }
        if errorDialogFactory { attachedErrorDialogFactories.insert(callId) }
    }

    func isCheckpointAttached(callId: String, presenter: Bool) -> Bool {
        attachedLock.lock()
        defer { attachedLock.unlock() }
        return presenter ? attachedPresenters.contains(callId) : attachedErrorDialogFactories.contains(callId)
    }

    func detachCheckpointCall(callId: String, presenter: Bool = false, errorDialogFactory: Bool = false) {
        attachedLock.lock()
        defer { attachedLock.unlock() }
        if presenter { attachedPresenters.remove(callId) }
        if errorDialogFactory { attachedErrorDialogFactories.remove(callId) }
    }
}
