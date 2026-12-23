// swiftlint:disable file_length type_body_length

import Foundation
import PurchasesHybridCommon
import RevenueCat
import Tauri

// purchases-capacitor: ios/Sources/RevenuecatPurchasesCapacitor/PurchasesPlugin.swift
//
// The same plugin on Tauri: Capacitor's call is Tauri's `Invoke` wrapped in `PluginCall` (PluginCall.swift),
// and the callbacks Capacitor keeps alive are Tauri channels. Everything else is purchases-capacitor's.
@objc(PurchasesPlugin)
public class PurchasesPlugin: Plugin, PurchasesDelegate {
    private let platformFlavor = "tauri"
    /// purchases-tauri's version (Cargo.toml and package.json)
    private let platformVersion = "0.2.3"

    private let customerInfoKey = "customerInfo"
    private let transactionKey = "transaction"

    private enum RefundRequestStatus: Int {
        case success = 0
        case userCancelled
        case error
    }

    // WIP: Need to handle concurrency for these...
    /// The page's listeners, by the id addCustomerInfoUpdateListener returned (Capacitor: the kept-alive calls' ids)
    private var customerInfoUpdateListeners: [(callbackId: String, channel: Channel)] = []
    private var logHandler: Channel?
    private var lastReceivedCustomerInfo: CustomerInfo?

    @objc public func configure(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard let apiKey = call.getOrRejectString("apiKey") else { return }
        let appUserID = call.getString("appUserID")
        var storeKitVersion = call.getString("storeKitVersion") ?? StoreKitVersion.default.name
        let purchasesAreCompletedByString = call.getString("purchasesAreCompletedBy")
        var purchasesAreCompletedBy: String? = nil
        if purchasesAreCompletedByString == PurchasesAreCompletedBy.revenueCat.name {
            purchasesAreCompletedBy = PurchasesAreCompletedBy.revenueCat.name
        } else {
            if let purchasesAreCompletedByObject = call.getObject("purchasesAreCompletedBy") {
                purchasesAreCompletedBy = purchasesAreCompletedByObject["type"] as? String
                if let newStoreKitVersion = purchasesAreCompletedByObject["storeKitVersion"] as? String,
                   newStoreKitVersion != storeKitVersion {
                    NSLog("""
                          [PurchasesTauri] Warning: storeKitVersion in purchasesAreCompletedBy object is
                          different from storeKitVersion in configure call. Using storeKitVersion from
                          purchasesAreCompletedBy object.
                          """)
                    storeKitVersion = newStoreKitVersion
                }
            }
        }
        let userDefaultsSuiteName = call.getString("userDefaultsSuiteName")
        let shouldShowInAppMessagesAutomatically = call.getBool("shouldShowInAppMessagesAutomatically") ?? true
        let entitlementVerificationMode = call.getString("entitlementVerificationMode")
        let diagnosticsEnabled = call.getBool("diagnosticsEnabled") ?? false
        let automaticDeviceIdentifierCollectionEnabled = call.getBool("automaticDeviceIdentifierCollectionEnabled")
            .map { NSNumber(value: $0) }
        let deviceIdentifierCollectionMode = call.getString("deviceIdentifierCollectionMode")
        let preferredLocale = call.getString("preferredUILocaleOverride")
        let useExternalPurchaseCustomLinks = call.getBool("useExternalPurchaseCustomLinks") ?? false
        let enableExternalPurchasesInSimulator = call.getBool("enableExternalPurchasesInSimulator") ?? true
        let forceAllowTestStoreInReleaseBuilds = call.getObject("dangerousSettings")?["forceAllowTestStoreInReleaseBuilds"] as? Bool ?? false
        let dangerousSettings = DangerousSettings(
            autoSyncPurchases: true,
            forceAllowTestStoreInReleaseBuilds: forceAllowTestStoreInReleaseBuilds
        )

        let purchases = Purchases.configure(apiKey: apiKey,
                                            appUserID: appUserID,
                                            purchasesAreCompletedBy: purchasesAreCompletedBy,
                                            userDefaultsSuiteName: userDefaultsSuiteName,
                                            platformFlavor: self.platformFlavor,
                                            platformFlavorVersion: self.platformVersion,
                                            storeKitVersion: storeKitVersion,
                                            dangerousSettings: dangerousSettings,
                                            shouldShowInAppMessagesAutomatically: shouldShowInAppMessagesAutomatically,
                                            verificationMode: entitlementVerificationMode,
                                            diagnosticsEnabled: diagnosticsEnabled,
                                            automaticDeviceIdentifierCollectionEnabled: automaticDeviceIdentifierCollectionEnabled,
                                            preferredLocale: preferredLocale,
                                            useExternalPurchaseCustomLinks: useExternalPurchaseCustomLinks,
                                            enableExternalPurchasesInSimulator: enableExternalPurchasesInSimulator,
                                            iamEnabled: false,
                                            keychainAccessGroup: nil,
                                            deviceIdentifierCollectionMode: deviceIdentifierCollectionMode)
        purchases.delegate = self
        call.resolve()
    }

    @objc public func getVirtualCurrencies(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        CommonFunctionality.getVirtualCurrencies(
            completion: self.getCompletionBlockHandler(
                call, 
                wrapperKey: "virtualCurrencies"
            )
        )
    }

    @objc public func invalidateVirtualCurrenciesCache(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        CommonFunctionality.invalidateVirtualCurrenciesCache()
        call.resolve()
    }

    @objc public func getCachedVirtualCurrencies(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        call.resolve([
            "cachedVirtualCurrencies": CommonFunctionality.getCachedVirtualCurrencies() ?? NSNull()
        ])
    }

    @objc public func parseAsWebPurchaseRedemption(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard let urlString = call.getOrRejectString("urlString") else { return }
        let result: [String: Any]
        if CommonFunctionality.isWebPurchaseRedemptionURL(urlString: urlString) {
            result = ["webPurchaseRedemption": ["redemptionLink": urlString]]
        } else {
            result = [
                "webPurchaseRedemption": NSNull()
            ]
        }
        call.resolve(result)
    }

    @objc public func redeemWebPurchase(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard let webPurchaseRedemption = call.getOrRejectObject("webPurchaseRedemption") else { return }
        guard let redemptionLink = webPurchaseRedemption["redemptionLink"] as? String else {
            call.reject("WebPurchaseRedemption parameter did not have a redemptionLink key")
            return
        }
        CommonFunctionality.redeemWebPurchase(urlString: redemptionLink,
                                              completion: self.getCompletionBlockHandler(call))
    }

    @objc public func setMockWebResults(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        NSLog("Cannot enable mock web results in iOS.")
        call.resolve()
    }

    @objc public func setSimulatesAskToBuyInSandbox(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard let simulatesAskToBuyInSandbox = call.getOrRejectBool("simulatesAskToBuyInSandbox") else { return }
        CommonFunctionality.simulatesAskToBuyInSandbox = simulatesAskToBuyInSandbox
        call.resolve()
    }

    @objc public func addCustomerInfoUpdateListener(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard let channel = self.getOrRejectChannel(invoke, call) else { return }
        let callbackId = String(channel.id)
        self.customerInfoUpdateListeners.append((callbackId: callbackId, channel: channel))
        if let lastReceivedCustomerInfo {
            channel.send(CommonFunctionality.encode(customerInfo: lastReceivedCustomerInfo).mapValues { Optional($0) })
        }
        call.resolve(["callbackId": callbackId])
    }

    @objc public func removeCustomerInfoUpdateListener(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard let callbackId = call.getOrRejectString("listenerToRemove") else { return }

        var wasRemoved = false
        if let index = self.customerInfoUpdateListeners.firstIndex(where: { $0.callbackId == callbackId }) {
            self.customerInfoUpdateListeners.remove(at: index)
            wasRemoved = true
        }
        call.resolve([
            "wasRemoved": wasRemoved
        ])
    }

    @objc public func getOfferings(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        CommonFunctionality.getOfferings(completion: self.getCompletionBlockHandler(call))
    }

    @objc public func getCurrentOfferingForPlacement(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let placementIdentifier = call.getOrRejectString("placementIdentifier") else { return }
        CommonFunctionality.getCurrentOffering(forPlacement: placementIdentifier, completion: self.getNullableCompletionBlockHandler(call))
    }

    @objc public func syncAttributesAndOfferingsIfNeeded(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        CommonFunctionality.syncAttributesAndOfferingsIfNeeded(completion: self.getCompletionBlockHandler(call))
    }

    @objc public func getProducts(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let productIds = call.getOrRejectStringArray("productIdentifiers") else { return }
        CommonFunctionality.getProductInfo(productIds) { products in
            call.resolve([
                "products": products
            ])
        }
    }

    @objc public func purchaseStoreProduct(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let storeProduct = call.getOrRejectObject("product") else { return }
        guard let productId = storeProduct["identifier"] as? String else {
            call.reject("Product parameter did not have identifier key")
            return
        }
        CommonFunctionality.purchase(product: productId,
                                     signedDiscountTimestamp: nil,
                                     completion: self.getCompletionBlockHandler(call))
    }

    @objc public func purchaseDiscountedProduct(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let storeProduct = call.getOrRejectObject("product") else { return }
        guard let productId = storeProduct["identifier"] as? String else {
            call.reject("Product parameter did not have identifier key")
            return
        }
        guard let discount = call.getOrRejectObject("discount") else { return }
        guard let signedDiscountTimestamp = discount["timestamp"] as? Int else {
            call.reject("Discount parameter did not have timestamp key")
            return
        }
        CommonFunctionality.purchase(product: productId,
                                     signedDiscountTimestamp: String(signedDiscountTimestamp),
                                     completion: self.getCompletionBlockHandler(call))
    }

    @objc public func purchasePackage(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let package = call.getOrRejectObject("aPackage") else { return }
        guard let packageId = package["identifier"] as? String else {
            call.reject("aPackage parameter did not have identifier key")
            return
        }
        guard let presentedOfferingContext = package["presentedOfferingContext"] as? [String: Any] else {
            call.reject("aPackage parameter did not have presentedOfferingContext key")
            return
        }
        CommonFunctionality.purchase(package: packageId,
                                     presentedOfferingContext: presentedOfferingContext,
                                     signedDiscountTimestamp: nil,
                                     completion: self.getCompletionBlockHandler(call))
    }

    @objc public func purchaseSubscriptionOption(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        self.rejectUnsupportedInIOS(call)
    }

    @objc public func purchaseDiscountedPackage(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let package = call.getOrRejectObject("aPackage") else { return }
        guard let packageId = package["identifier"] as? String else {
            call.reject("aPackage parameter did not have identifier key")
            return
        }
        guard let presentedOfferingContext = package["presentedOfferingContext"] as? [String: Any] else {
            call.reject("aPackage parameter did not have presentedOfferingContext key")
            return
        }
        guard let discount = call.getOrRejectObject("discount") else { return }
        guard let signedDiscountTimestamp = discount["timestamp"] as? Int else {
            call.reject("Discount parameter did not have timestamp key")
            return
        }
        CommonFunctionality.purchase(package: packageId,
                                     presentedOfferingContext: presentedOfferingContext,
                                     signedDiscountTimestamp: String(signedDiscountTimestamp),
                                     completion: self.getCompletionBlockHandler(call))
    }

    @objc public func restorePurchases(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        CommonFunctionality.restorePurchases(completion:
                                                self.getCompletionBlockHandler(call, wrapperKey: self.customerInfoKey))
    }

    @objc public func recordPurchase(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let productID = call.getOrRejectString("productID") else { return }
        if #available(iOS 15.0, macOS 12.0, tvOS 15.0, watchOS 8.0, *) {
            CommonFunctionality.recordPurchase(productID: productID,
                                               completion: self.getCompletionBlockHandler(call,
                                                                                          wrapperKey: self.transactionKey))
        } else {
            NSLog("[Purchases] Warning: tried to record purchase, but it's only available on iOS 15.0+")
            call.unavailable()
        }
    }

    @objc public func getAppUserID(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        call.resolve([
            "appUserID": CommonFunctionality.appUserID
        ])
    }

    @objc public func getStorefront(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        CommonFunctionality.getStorefront { storefront in
            if let storefront = storefront {
                call.resolve(storefront)
            } else {
                call.reject("Storefront info could not be obtained for account.")
            }
        }
    }

    @objc public func logIn(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let appUserID = call.getOrRejectString("appUserID") else { return }
        CommonFunctionality.logIn(appUserID: appUserID, completion: self.getCompletionBlockHandler(call))
    }

    @objc public func logOut(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        CommonFunctionality.logOut(completion: self.getCompletionBlockHandler(call, wrapperKey: self.customerInfoKey))
    }

    @objc public func setLogLevel(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard let logLevel = call.getOrRejectString("level") else { return }
        CommonFunctionality.setLogLevel(logLevel)
        call.resolve()
    }

    @objc public func setLogHandler(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard let channel = self.getOrRejectChannel(invoke, call) else { return }
        // The latest handler replaces the one before (Capacitor kept every call alive)
        self.logHandler = channel
        CommonFunctionality.setLogHander { [weak self] log in
            let payload: JsonObject = log.mapValues { $0 as Any? }
            self?.logHandler?.send(payload)
        }
        call.resolve()
    }

    @objc public func getCustomerInfo(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        CommonFunctionality.customerInfo(completion: self.getCompletionBlockHandler(call,
                                                                                    wrapperKey: self.customerInfoKey))
    }

    @objc public func syncPurchases(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        CommonFunctionality.syncPurchases(completion: self.getCompletionBlockHandler(call))
    }

    @objc public func syncObserverModeAmazonPurchase(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        self.rejectUnsupportedInIOS(call)
    }

    @objc public func syncAmazonPurchase(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        self.rejectUnsupportedInIOS(call)
    }

    @objc public func enableAdServicesAttributionTokenCollection(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        if #available(iOS 14.3, *) {
            CommonFunctionality.enableAdServicesAttributionTokenCollection()
        }
        call.resolve()
    }

    @objc public func isAnonymous(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        call.resolve([
            "isAnonymous": CommonFunctionality.isAnonymous
        ])
    }

    @objc public func checkTrialOrIntroductoryPriceEligibility(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let productIds = call.getOrRejectStringArray("productIdentifiers") else { return }

        CommonFunctionality.checkTrialOrIntroductoryPriceEligibility(for: productIds) { eligibilityResults in
            call.resolve(eligibilityResults)
        }
    }

    @objc public func getPromotionalOffer(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let storeProduct = call.getOrRejectObject("product") else { return }
        guard let productId = storeProduct["identifier"] as? String else {
            call.reject("Product parameter did not have identifier key")
            return
        }
        guard let discount = call.getOrRejectObject("discount") else { return }
        guard let discountIdentifier = discount["identifier"] as? String else {
            call.reject("Discount parameter did not have identifier key")
            return
        }

        CommonFunctionality.promotionalOffer(for: productId,
                                             discountIdentifier: discountIdentifier,
                                             completion: self.getCompletionBlockHandler(call))
    }

    @objc public func getEligibleWinBackOffersForProduct(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard #available(iOS 18.0, macOS 15.0, tvOS 18.0, watchOS 11.0, visionOS 2.0, *) else {
            NSLog("[Purchases] Warning: iOS win-back offers are only available on iOS 18.0+")
            call.unavailable()
            return
        }

        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let product = call.getOrRejectObject("product"),
              let productID = product["identifier"] as? String else {
            call.reject("Product does not contain an identifier.")
            return
        }

        CommonFunctionality.eligibleWinBackOffers(
            for: productID,
            completion: self.getCompletionBlockHandlerForArrayResponse(
                call,
                wrapperKey: "eligibleWinBackOffers"
            )
        )
    }

    @objc public func getEligibleWinBackOffersForPackage(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard #available(iOS 18.0, macOS 15.0, tvOS 18.0, watchOS 11.0, visionOS 2.0, *) else {
            NSLog("[Purchases] Warning: iOS win-back offers are only available on iOS 18.0+")
            call.unavailable()
            return
        }

        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let aPackage = call.getOrRejectObject("aPackage"),
              let product = aPackage["product"] as? [String: Any],
              let productID = product["identifier"] as? String else {
            call.reject("Package did not contain a product with a product identifier.")
            return
        }

        CommonFunctionality.eligibleWinBackOffers(
            for: productID,
            completion: self.getCompletionBlockHandlerForArrayResponse(
                call,
                wrapperKey: "eligibleWinBackOffers"
            )
        )
    }

    @objc public func purchaseProductWithWinBackOffer(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard #available(iOS 18.0, macOS 15.0, tvOS 18.0, watchOS 11.0, visionOS 2.0, *) else {
            NSLog("[Purchases] Warning: iOS win-back offers are only available on iOS 18.0+")
            call.unavailable()
            return
        }

        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let product = call.getOrRejectObject("product") else { return }
        guard let productID = product["identifier"] as? String else {
            call.reject("Product does not contain an identifier.")
            return
        }

        guard let winBackOffer = call.getOrRejectObject("winBackOffer") else { return }
        guard let winBackOfferID = winBackOffer["identifier"] as? String else {
            call.reject("Win-back offer does not contain an identifier.")
            return
        }

        CommonFunctionality.purchase(
            product: productID,
            winBackOfferID: winBackOfferID,
            completion: self.getCompletionBlockHandler(call)
        )
    }

    @objc public func purchasePackageWithWinBackOffer(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard #available(iOS 18.0, macOS 15.0, tvOS 18.0, watchOS 11.0, visionOS 2.0, *) else {
            NSLog("[Purchases] Warning: iOS win-back offers are only available on iOS 18.0+")
            call.unavailable()
            return
        }

        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let aPackage = call.getOrRejectObject("aPackage") else { return }
        guard let packageID = aPackage["identifier"] as? String else {
            call.reject("Package does not contain an identifier.")
            return
        }

        guard let winBackOffer = call.getOrRejectObject("winBackOffer") else { return }
        guard let winBackOfferID = winBackOffer["identifier"] as? String else {
            call.reject("Win-back offer does not contain an identifier.")
            return
        }

        guard let presentedOfferingContext = aPackage["presentedOfferingContext"] as? [String: Any] else {
            call.reject("aPackage parameter did not have presentedOfferingContext key")
            return
        }

        CommonFunctionality.purchase(
            package: packageID,
            presentedOfferingContext: presentedOfferingContext,
            winBackOfferID: winBackOfferID,
            completion: self.getCompletionBlockHandler(call)
        )
    }

    @objc public func invalidateCustomerInfoCache(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        CommonFunctionality.invalidateCustomerInfoCache()
        call.resolve()
    }

    @objc public func presentCodeRedemptionSheet(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        if #available(iOS 14.0, *) {
            CommonFunctionality.presentCodeRedemptionSheet()
        }
        call.resolve()
    }

    @objc public func setProxyURL(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        let url = call.getString("url")
        CommonFunctionality.proxyURLString = url
        call.resolve()
    }

    @objc public func collectDeviceIdentifiers(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        CommonFunctionality.collectDeviceIdentifiers()
        call.resolve()
    }

    @objc public func canMakePayments(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let features = call.getArray("features", []) as? [Int] ?? []
        let canMakePayments = CommonFunctionality.canMakePaymentsWithFeatures(features)
        call.resolve([
            "canMakePayments": canMakePayments
        ])
    }

    @objc public func beginRefundRequestForActiveEntitlement(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        if #available(iOS 15.0, *) {
            CommonFunctionality.beginRefundRequestForActiveEntitlement(completion:
                                                                        self.getBeginRefundRequestCompletion(call))
        } else {
            call.unavailable()
        }
    }

    @objc public func beginRefundRequestForEntitlement(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let entitlementInfo = call.getOrRejectObject("entitlementInfo") else { return }
        guard let entitlementId = entitlementInfo["identifier"] as? String else {
            call.reject("entitlementInfo parameter did not have identifier field")
            return
        }

        if #available(iOS 15.0, *) {
            CommonFunctionality.beginRefundRequest(entitlementId: entitlementId,
                                                   completion: self.getBeginRefundRequestCompletion(call))
        } else {
            call.unavailable()
        }
    }

    @objc public func beginRefundRequestForProduct(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        guard let storeProduct = call.getOrRejectObject("storeProduct") else { return }
        guard let productId = storeProduct["identifier"] as? String else {
            call.reject("storeProduct parameter did not have identifier field")
            return
        }

        if #available(iOS 15.0, *) {
            CommonFunctionality.beginRefundRequest(productId: productId,
                                                   completion: self.getBeginRefundRequestCompletion(call))
        } else {
            call.unavailable()
        }
    }

    @objc public func showInAppMessages(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let intMessageTypes = call.getArray("messageTypes") as? [Int]
        #if os(iOS) || targetEnvironment(macCatalyst) || VISION_OS
        if #available(iOS 16.0, *) {
            if let intMessageTypes {
                let messageTypes = intMessageTypes.map({ intNumber in
                    NSNumber(integerLiteral: intNumber)
                })
                CommonFunctionality.showStoreMessages(forRawValues: Set(messageTypes)) {
                    call.resolve()
                }
            } else {
                CommonFunctionality.showStoreMessages {
                    call.resolve()
                }
            }
        } else {
            NSLog("[Purchases] Warning: tried to show in app messages, but it's only available on iOS 16.0+")
            call.resolve()
        }
        #else
        NSLog("[Purchases] Warning: tried to show in app messages, but it's only available on iOS or macCatalyst")
        call.resolve()
        #endif
    }

    @objc public func isConfigured(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        call.resolve([
            "isConfigured": Purchases.isConfigured
        ])
    }

    @objc public func overridePreferredUILocale(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let locale = call.getString("locale")
        CommonFunctionality.overridePreferredLocale(locale)
        call.resolve()
    }

    @objc public func trackCustomPaywallImpression(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let data = call.options.mappingNSNullToNil()
        CommonFunctionality.trackCustomPaywallImpression(data)
        call.resolve()
    }

    public func purchases(_ purchases: Purchases, receivedUpdated customerInfo: CustomerInfo) {
        let encoded = CommonFunctionality.encode(customerInfo: customerInfo).mapValues { Optional($0) }
        self.customerInfoUpdateListeners.forEach { listener in
            listener.channel.send(encoded)
        }
        self.lastReceivedCustomerInfo = customerInfo
    }

}

private extension Dictionary where Key == String, Value == Any {
    func mappingNSNullToNil() -> [String: Any] {
        compactMapValues { valueByMappingNSNullToNil($0) }
    }
}

private func valueByMappingNSNullToNil(_ value: Any) -> Any? {
    switch value {
    case is NSNull:
        return nil
    case let dictionary as [String: Any]:
        return dictionary.mappingNSNullToNil()
    case let array as [Any]:
        return array.compactMap { valueByMappingNSNullToNil($0) }
    default:
        return value
    }
}

struct ChannelArgs: Decodable {
    let handler: Channel
}

private extension PurchasesPlugin {
    /// The page's channel for a callback (Capacitor: the call it keeps alive)
    func getOrRejectChannel(_ invoke: Invoke, _ call: PluginCall) -> Channel? {
        guard let args = try? invoke.parseArgs(ChannelArgs.self) else {
            call.reject("Must provide handler parameter")
            return nil
        }
        return args.handler
    }
}

@_cdecl("init_plugin_purchases_tauri")
public func initPlugin() -> Plugin {
    return PurchasesPlugin()
}
