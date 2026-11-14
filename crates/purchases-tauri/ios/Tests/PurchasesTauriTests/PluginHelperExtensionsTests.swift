// purchases-capacitor: ios/Tests/RevenuecatPurchasesCapacitorTests/PluginHelperExtensionsTests.swift
import PurchasesHybridCommon
import Tauri
import XCTest

@testable import purchases_tauri

final class RejectWithErrorContainerTests: XCTestCase {

    func testPayloadSitsUnderExactlyOneDataLevel() throws {
        let rejection = try reject(container())

        let payload = try XCTUnwrap(rejection["data"] as? [String: Any])

        XCTAssertNil(payload["data"], "the payload is nested twice")
        XCTAssertEqual(payload["code"] as? Int, 11)
        XCTAssertEqual(payload["message"] as? String, "There was a credentials issue.")
        XCTAssertEqual(payload["readableErrorCode"] as? String, "INVALID_CREDENTIALS")
    }

    func testMessageAndCodeTravelOutsideThePayload() throws {
        let rejection = try reject(container())

        XCTAssertEqual(rejection["code"] as? String, "11")
        XCTAssertEqual(rejection["message"] as? String, "There was a credentials issue.")
    }

    func testAPluginRejectionHasNoDataAndMaybeNoCode() throws {
        var sent: [String: Any]?
        let call = PluginCall(invoke { sent = $0 })
        call.reject("Purchases must be configured before calling this function")
        let rejection = try XCTUnwrap(sent?[PluginCall.rejectionKey] as? [String: Any])
        XCTAssertEqual(rejection.count, 1)
        XCTAssertEqual(rejection["message"] as? String, "Purchases must be configured before calling this function")

        call.unimplemented("This functionality is not available in iOS")
        let unimplemented = try XCTUnwrap(sent?[PluginCall.rejectionKey] as? [String: Any])
        XCTAssertEqual(unimplemented["code"] as? String, "UNIMPLEMENTED")
    }

    func testArgumentsAreTheObjectThePageSent() {
        let call = PluginCall(Invoke(command: "purchasePackage", callback: 1, error: 2,
                                     sendResponse: { _, _ in }, sendChannelData: { _, _ in },
                                     data: #"{"aPackage":{"identifier":"$rc_monthly"},"googleIsPersonalizedPrice":null}"#))
        XCTAssertEqual(call.getObject("aPackage")?["identifier"] as? String, "$rc_monthly")
        XCTAssertNil(call.getBool("googleIsPersonalizedPrice"))
        XCTAssertNil(call.getString("missing"))
    }

    private func container() -> ErrorContainer {
        let error = NSError(domain: "RevenueCat.ErrorCode",
                            code: 11,
                            userInfo: [NSLocalizedDescriptionKey: "There was a credentials issue.",
                                       "readable_error_code": "INVALID_CREDENTIALS"])
        return ErrorContainer(error: error, extraPayload: [:])
    }

    /// An Invoke that hands what the plugin resolves to `onResolve` (and fails on a Tauri rejection)
    private func invoke(_ onResolve: @escaping ([String: Any]) -> Void) -> Invoke {
        return Invoke(command: "getOfferings", callback: 1, error: 2,
                      sendResponse: { id, payload in
                          XCTAssertEqual(id, 1, "rejected through Tauri instead of the marked result")
                          let object = payload.map { PluginCall.parse($0) } ?? [:]
                          onResolve(object)
                      },
                      sendChannelData: { _, _ in },
                      data: "{}")
    }

    private func reject(_ container: ErrorContainer) throws -> [String: Any] {
        var sent: [String: Any]?
        let call = PluginCall(invoke { sent = $0 })

        PurchasesPlugin().rejectWithErrorContainer(call, error: container)

        return try XCTUnwrap(sent?[PluginCall.rejectionKey] as? [String: Any])
    }
}
