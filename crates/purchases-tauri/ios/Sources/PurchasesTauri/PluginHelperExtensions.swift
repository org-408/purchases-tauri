// purchases-capacitor: ios/Sources/RevenuecatPurchasesCapacitor/PluginHelperExtensions.swift
import Foundation
import PurchasesHybridCommon
import RevenueCat

internal extension PurchasesPlugin {
    func rejectIfPurchasesNotConfigured(_ call: PluginCall) -> Bool {
        if !Purchases.isConfigured {
            call.reject("Purchases must be configured before calling this function")
            return false
        }
        return true
    }

    func rejectUnsupportedInIOS(_ call: PluginCall) {
        call.unimplemented("This functionality is not available in iOS")
    }

    func rejectWithErrorContainer(_ call: PluginCall, error: ErrorContainer) {
        call.reject("\(error.message)", "\(error.code)", error.error, error.info)
    }

    func getNullableCompletionBlockHandler(_ call: PluginCall,
                                           wrapperKey: String? = nil) -> (([String: Any]?, ErrorContainer?) -> Void) {
        func handleResponse(response: [String: Any]?, error: ErrorContainer?) {
            if let error {
                rejectWithErrorContainer(call, error: error)
            } else if let response {
                let mapToResolve: [String: Any] = {
                    if let wrapperKey {
                        return [wrapperKey: response]
                    } else {
                        return response
                    }
                }()
                call.resolve(mapToResolve)
            } else {
                call.resolve()
            }
        }
        return handleResponse
    }

    func getCompletionBlockHandler(_ call: PluginCall,
                                   wrapperKey: String? = nil) -> (([String: Any]?, ErrorContainer?) -> Void) {
        func handleResponse(response: [String: Any]?, error: ErrorContainer?) {
            if let error {
                rejectWithErrorContainer(call, error: error)
            } else if let response {
                let mapToResolve: [String: Any] = {
                    if let wrapperKey {
                        return [wrapperKey: response]
                    } else {
                        return response
                    }
                }()
                call.resolve(mapToResolve)
            } else {
                call.reject("Incorrect completion. No response nor error passed.")
            }
        }
        return handleResponse
    }

    func getCompletionBlockHandlerForArrayResponse(
        _ call: PluginCall,
        wrapperKey: String
    ) -> ([[String: Any]]?, ErrorContainer?) -> Void {
        func handleResponse(response: [[String: Any]]?, error: ErrorContainer?) {
            if let error {
                rejectWithErrorContainer(call, error: error)
            } else if let response {
                let mapToResolve: [String: Any] = [wrapperKey: response]
                call.resolve(mapToResolve)
            } else {
                call.reject("Incorrect completion. No response nor error passed.")
            }
        }
        return handleResponse
    }

    func getBeginRefundRequestCompletion(_ call: PluginCall) -> (ErrorContainer?) -> Void {
        func resolveWithCode(_ code: Int) {
            call.resolve([
                "refundRequestStatus": code
            ])
        }
        func handleResponse(error: ErrorContainer?) {
            if let error {
                if error.info["userCancelled"] != nil {
                    resolveWithCode(RefundRequestStatus.userCancelled.rawValue)
                } else {
                    resolveWithCode(RefundRequestStatus.error.rawValue)
                }
            } else {
                resolveWithCode(RefundRequestStatus.success.rawValue)
            }
        }
        return handleResponse
    }
}
