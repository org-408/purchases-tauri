import Tauri
import XCTest

@testable import purchases_tauri_ui

final class PluginCallTests: XCTestCase {

    func testARejectionTravelsAsTheMarkedResult() throws {
        var resolved: String?
        let invoke = Invoke(command: "presentPaywallIfNeeded", callback: 1, error: 2,
                            sendResponse: { id, payload in
                                XCTAssertEqual(id, 1, "rejected through Tauri instead of the marked result")
                                resolved = payload
                            },
                            sendChannelData: { _, _ in },
                            data: #"{"displayCloseButton":true}"#)
        let call = PluginCall(invoke)
        XCTAssertEqual(call.getBool("displayCloseButton"), true)

        call.reject("Required entitlement identifier is missing", "PAYWALL_ERROR")

        let sent = PluginCall.parse(try XCTUnwrap(resolved))
        let rejection = try XCTUnwrap(sent[PluginCall.rejectionKey] as? [String: Any])
        XCTAssertEqual(rejection["code"] as? String, "PAYWALL_ERROR")
        XCTAssertEqual(rejection["message"] as? String, "Required entitlement identifier is missing")
        XCTAssertNil(rejection["data"])
    }
}
