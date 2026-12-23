import Foundation
import PurchasesHybridCommonUI
import RevenueCatUI
import Tauri

// purchases-capacitor-ui: ios/Sources/RevenuecatPurchasesCapacitorUI/RevenueCatUIPlugin.swift
//
// The same plugin on Tauri: Capacitor's call is Tauri's `Invoke` wrapped in `PluginCall` (PluginCall.swift), and
// Capacitor's `notifyListeners` is Tauri's `trigger`. Everything else is purchases-capacitor-ui's.
@objc(RevenueCatUIPlugin)
public class RevenueCatUIPlugin: Plugin {

    // MARK: - Properties

    /// PaywallProxy for iOS 15.0+, will be nil on older iOS versions
    private var _paywallProxy: PaywallProxyType?

    /// CustomerCenterProxy for iOS 15.0+, will be nil on older iOS versions
    private var _customerCenterProxy: CustomerCenterProxyType?

    /// Delegate adapter retained strongly since PaywallProxy.delegate is weak
    private var _delegateAdapter: AnyObject?

    /// Whether the page listens for onPurchaseInitiated (Capacitor: hasListeners). Tauri's plugin does not tell, and
    /// the page registers that listener exactly when it passes a listener or purchase logic (guest-js/index.ts).
    fileprivate var pageHandlesPurchaseInitiated = false

    /// The checkpoint calls whose page registered a paywall presenter / an error dialog factory (Capacitor:
    /// hasListeners for checkpointPaywallPresentation / checkpointErrorDialogRequested), see Checkpoints.swift
    var attachedPresenters = Set<String>()
    var attachedErrorDialogFactories = Set<String>()
    let attachedLock = NSLock()

    // MARK: - Initialization

    override init() {
        super.init()

        // Initialize proxies if iOS 15.0+ is available
        if #available(iOS 15.0, *) {
            let proxy = PaywallProxy()
            let adapter = PaywallDelegateAdapter()
            adapter.plugin = self
            proxy.delegate = adapter
            _paywallProxy = proxy
            _delegateAdapter = adapter
            _customerCenterProxy = CustomerCenterProxy()
        }
    }

    // MARK: - Plugin Methods

    @objc public func presentPaywall(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        // Ensure UI operations run on the main thread
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.reject("Plugin instance was deallocated", "PAYWALL_ERROR")
                return
            }

            guard #available(iOS 15.0, *), let proxy = self._paywallProxy else {
                call.reject("PaywallViewController requires iOS 15.0 or newer", "PAYWALL_ERROR")
                return
            }

            let offeringOptions = self.processOfferingOptions(call)
            let displayCloseButton = call.getBool("displayCloseButton") ?? false
            let hasPurchaseLogic = call.getBool("hasPurchaseLogic") ?? false

            var options: [String: Any] = [
                "displayCloseButton": displayCloseButton,
                "shouldBlockTouchEvents": true
            ]

            self.applyPresentationMode(from: call, to: &options)
            self.applyCustomVariables(from: call, to: &options)

            if let offeringOptions = offeringOptions {
                options.merge(offeringOptions) { _, offeringOption in
                    offeringOption
                }
            }

            let bridge = hasPurchaseLogic ? self.createPurchaseLogicBridge() : nil
            self.pageHandlesPurchaseInitiated = (call.getBool("hasPaywallListener") ?? false) || hasPurchaseLogic

            let resultHandler: (String) -> Void = { result in
                DispatchQueue.main.async {
                    call.resolve(["result": result])
                }
            }

            proxy.presentPaywall(
                options: options,
                purchaseLogicBridge: bridge,
                paywallResultHandler: resultHandler
            )
        }
    }

    @objc public func presentPaywallIfNeeded(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        // Ensure UI operations run on the main thread
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.reject("Plugin instance was deallocated", "PAYWALL_ERROR")
                return
            }

            guard #available(iOS 15.0, *), let proxy = self._paywallProxy else {
                call.reject("PaywallViewController requires iOS 15.0 or newer", "PAYWALL_ERROR")
                return
            }

            guard let requiredEntitlementIdentifier = call.getString("requiredEntitlementIdentifier") else {
                call.reject("Required entitlement identifier is missing", "PAYWALL_ERROR")
                return
            }

            let offeringOptions = self.processOfferingOptions(call)
            let displayCloseButton = call.getBool("displayCloseButton") ?? false
            let hasPurchaseLogic = call.getBool("hasPurchaseLogic") ?? false

            var options: [String: Any] = [
                "displayCloseButton": displayCloseButton,
                "shouldBlockTouchEvents": true,
                "requiredEntitlementIdentifier": requiredEntitlementIdentifier
            ]

            self.applyPresentationMode(from: call, to: &options)
            self.applyCustomVariables(from: call, to: &options)

            if let offeringOptions = offeringOptions {
                options.merge(offeringOptions) { _, offeringOption in
                    offeringOption
                }
            }

            let bridge = hasPurchaseLogic ? self.createPurchaseLogicBridge() : nil
            self.pageHandlesPurchaseInitiated = (call.getBool("hasPaywallListener") ?? false) || hasPurchaseLogic

            let resultHandler: (String) -> Void = { result in
                DispatchQueue.main.async {
                    call.resolve(["result": result])
                }
            }

            proxy.presentPaywallIfNeeded(
                options: options,
                purchaseLogicBridge: bridge,
                paywallResultHandler: resultHandler
            )
        }
    }

    @objc public func presentCustomerCenter(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        // Ensure UI operations run on the main thread
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.reject("Plugin instance was deallocated", "CUSTOMER_CENTER_ERROR")
                return
            }

            guard #available(iOS 15.0, *), let proxy = self._customerCenterProxy else {
                call.reject("CustomerCenterViewController requires iOS 15.0 or newer", "CUSTOMER_CENTER_ERROR")
                return
            }

            proxy.present(resultHandler: { [weak self] in
                guard self != nil else { return }
                DispatchQueue.main.async {
                    call.resolve()
                }
            })
        }
    }

    @objc public func resumePurchaseInitiated(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        call.withRequiredRequestId { requestId in
            let shouldProceed = call.getBool("shouldProceed") ?? true
            if #available(iOS 15.0, *) {
                PaywallProxy.resumePurchasePackageInitiated(requestId: requestId, shouldProceed: shouldProceed)
            }
        }
    }

    @objc public func resumePurchaseLogicPurchase(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        resolvePurchaseLogicResult(call)
    }

    @objc public func resumePurchaseLogicRestore(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        resolvePurchaseLogicResult(call)
    }

    private func resolvePurchaseLogicResult(_ call: PluginCall) {
        call.withRequiredRequestId { requestId in
            let resultStr = call.getString("result") ?? HybridPurchaseLogicBridge.resultError
            let errorMessage = call.getObject("error")?["message"] as? String
            if #available(iOS 15.0, *) {
                HybridPurchaseLogicBridge.resolveResult(
                    requestId: requestId,
                    resultString: resultStr,
                    errorMessage: errorMessage
                )
            }
        }
    }

    private func applyPresentationMode(from call: PluginCall, to options: inout [String: Any]) {
        if call.getBool("useFullScreenPresentation") == true {
            options["useFullScreenPresentation"] = true
        }
    }

    private func applyCustomVariables(from call: PluginCall, to options: inout [String: Any]) {
        if let customVariables = call.getObject("customVariables") {
            options[PaywallProxy.PaywallOptionsKeys.customVariables] = customVariables
        }
    }
}

private extension PluginCall {
    func withRequiredRequestId(_ block: (String) -> Void) {
        guard let requestId = getString("requestId") else {
            reject("Missing requestId", "PAYWALL_ERROR")
            return
        }
        block(requestId)
        resolve()
    }
}

// MARK: - Delegate Adapter

@available(iOS 15.0, *)
private class PaywallDelegateAdapter: NSObject, PaywallViewControllerDelegateWrapper {
    weak var plugin: RevenueCatUIPlugin?

    func paywallViewController(_ controller: PaywallViewController,
                                didStartPurchaseWith packageDictionary: [String: Any]) {
        plugin?.notifyListeners("onPurchaseStarted", data: ["packageBeingPurchased": packageDictionary])
    }

    func paywallViewController(_ controller: PaywallViewController,
                                didFinishPurchasingWith customerInfoDictionary: [String: Any],
                                transaction transactionDictionary: [String: Any]) {
        plugin?.notifyListeners("onPurchaseCompleted", data: [
            "customerInfo": customerInfoDictionary,
            "storeTransaction": transactionDictionary
        ])
    }

    func paywallViewController(_ controller: PaywallViewController,
                                didFailPurchasingWith errorDictionary: [String: Any]) {
        plugin?.notifyListeners("onPurchaseError", data: ["error": errorDictionary])
    }

    func paywallViewControllerDidCancelPurchase(_ controller: PaywallViewController) {
        plugin?.notifyListeners("onPurchaseCancelled", data: [:])
    }

    func paywallViewControllerDidStartRestore(_ controller: PaywallViewController) {
        plugin?.notifyListeners("onRestoreStarted", data: [:])
    }

    func paywallViewController(_ controller: PaywallViewController,
                                didFinishRestoringWith customerInfoDictionary: [String: Any]) {
        plugin?.notifyListeners("onRestoreCompleted", data: ["customerInfo": customerInfoDictionary])
    }

    func paywallViewController(_ controller: PaywallViewController,
                                didFailRestoringWith errorDictionary: [String: Any]) {
        plugin?.notifyListeners("onRestoreError", data: ["error": errorDictionary])
    }

    func paywallViewControllerDidOpenWebCheckout(_ controller: PaywallViewController) {
        plugin?.notifyListeners("onWebCheckoutOpened", data: [:])
    }

    func paywallViewController(_ controller: PaywallViewController,
                                didOpenURL url: String) {
        plugin?.notifyListeners("onUrlOpened", data: ["url": url])
    }

    func paywallViewController(_ controller: PaywallViewController,
                                didTrackInteraction eventDictionary: [String: Any]) {
        plugin?.notifyListeners("onInteraction", data: eventDictionary)
    }

    func paywallViewControllerWasDismissed(_ controller: PaywallViewController) {
        plugin?.notifyListeners("paywallDismissed", data: [:])
    }

    func paywallViewController(_ controller: PaywallViewController,
                                didInitiatePurchaseWith packageDictionary: [String: Any],
                                requestId: String) {
        if plugin?.pageHandlesPurchaseInitiated == true {
            plugin?.notifyListeners("onPurchaseInitiated", data: [
                "package": packageDictionary,
                "requestId": requestId
            ])
        } else {
            // No JS listeners registered — auto-resume to avoid hanging the purchase flow.
            PaywallProxy.resumePurchasePackageInitiated(requestId: requestId, shouldProceed: true)
        }
    }

}

// MARK: - PurchaseLogic Bridge

@available(iOS 15.0, *)
private extension RevenueCatUIPlugin {

    func createPurchaseLogicBridge() -> HybridPurchaseLogicBridge {
        return HybridPurchaseLogicBridge(
            onPerformPurchase: { [weak self] eventData in
                self?.notifyListeners("onPerformPurchaseRequest", data: eventData)
            },
            onPerformRestore: { [weak self] eventData in
                self?.notifyListeners("onPerformRestoreRequest", data: eventData)
            }
        )
    }
}

// MARK: - Offering Options Processing

@available(iOS 15.0, *)
private extension RevenueCatUIPlugin {

    func processOfferingOptions(_ call: PluginCall) -> [String: Any]? {
        let offering = call.getObject("offering")
        let offeringIdentifier = offering?["identifier"] as? String
        let availablePackages = offering?["availablePackages"] as? [Any]
        let firstPackage = availablePackages?.first as? [String: Any]
        let presentedOfferingContext = firstPackage?["presentedOfferingContext"] as? [String: Any]
        let contextOfferingIdentifier = presentedOfferingContext?["offeringIdentifier"]
        let contextPlacementIdentifier = presentedOfferingContext?["placementIdentifier"]
        let contextTargetingContext = presentedOfferingContext?["targetingContext"] as? [String: Any]
        let contextTargetingRevision = contextTargetingContext?["revision"]
        let contextTargetingRuleId = contextTargetingContext?["ruleId"]

        var options: [String: Any] = [:]
        if let offeringIdentifier = offeringIdentifier {
            options[PaywallProxy.PaywallOptionsKeys.offeringIdentifier] = offeringIdentifier
            if let presentedOfferingContext = presentedOfferingContext,
                let contextOfferingIdentifier = contextOfferingIdentifier {
                var presentedOfferingContextMap = [
                    PaywallProxy.PresentedOfferingContextKeys.offeringIdentifier: contextOfferingIdentifier,
                    PaywallProxy.PresentedOfferingContextKeys.placementIdentifier: contextPlacementIdentifier,
                ]
                if let contextTargetingRevision = contextTargetingRevision,
                    let contextTargetingRuleId {
                    presentedOfferingContextMap[PaywallProxy.PresentedOfferingContextKeys.targetingContext] = [
                        PaywallProxy.PresentedOfferingTargetingContextKeys.revision: contextTargetingRevision,
                        PaywallProxy.PresentedOfferingTargetingContextKeys.ruleId: contextTargetingRuleId
                    ]
                }
                options[PaywallProxy.PaywallOptionsKeys.presentedOfferingContext] = presentedOfferingContextMap
            }
            return options
        } else {
            return nil
        }
    }
}

// MARK: - Type Aliases to avoid direct type references

/// Type alias for PaywallProxy to avoid direct reference to the concrete type
private protocol PaywallProxyType: AnyObject {
    func presentPaywall(options: [String: Any], purchaseLogicBridge: HybridPurchaseLogicBridge?, paywallResultHandler: @escaping (String) -> Void)
    func presentPaywallIfNeeded(options: [String: Any], purchaseLogicBridge: HybridPurchaseLogicBridge?, paywallResultHandler: @escaping (String) -> Void)
}

/// Type alias for CustomerCenterProxy to avoid direct reference to the concrete type
private protocol CustomerCenterProxyType: AnyObject {
    func present(resultHandler: @escaping () -> Void)
}

// MARK: - Proxy Conformances

@available(iOS 15.0, *)
extension PaywallProxy: PaywallProxyType {}

@available(iOS 15.0, *)
extension CustomerCenterProxy: CustomerCenterProxyType {}

// MARK: - Tauri

extension RevenueCatUIPlugin {
    /// Capacitor's notifyListeners, on Tauri's trigger
    func notifyListeners(_ eventName: String, data: [String: Any]) {
        trigger(eventName, data: JSTypes.coerceDictionaryToJSObject(data) ?? [:])
    }
}

@_cdecl("init_plugin_purchases_tauri_ui")
public func initPlugin() -> Plugin {
    return RevenueCatUIPlugin()
}
