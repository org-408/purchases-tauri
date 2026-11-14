import Foundation
import Tauri

/// purchases-capacitor's plugin is written against Capacitor's `CAPPluginCall`. This is the part of that surface it
/// uses, on Tauri's `Invoke`, so the plugin's code stays purchases-capacitor's line for line.
///
/// The arguments are the object the page sent (what `CAPPluginCall.options` holds). A rejection resolves a marked
/// result instead of rejecting (`PluginCall.rejectionKey`), and the Rust side turns it back into
/// `{ code, message, data }`, the error purchases-capacitor rejects with.
final class PluginCall {
    /// Also in the Rust side (`src/error.rs`)
    static let rejectionKey = "__purchasesTauriStoreError"

    let invoke: Invoke
    let options: [String: Any]

    init(_ invoke: Invoke) {
        self.invoke = invoke
        self.options = PluginCall.parse(invoke.getRawArgs())
    }

    static func parse(_ rawArgs: String) -> [String: Any] {
        let data = Data(rawArgs.utf8)
        return ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any]) ?? [:]
    }

    var jsObjectRepresentation: [String: Any] {
        return options
    }

    func getString(_ key: String) -> String? {
        return options[key] as? String
    }

    func getBool(_ key: String) -> Bool? {
        return options[key] as? Bool
    }

    func getInt(_ key: String) -> Int? {
        return options[key] as? Int
    }

    func getArray(_ key: String) -> [Any]? {
        return options[key] as? [Any]
    }

    func getArray(_ key: String, _ defaultValue: [Any]) -> [Any] {
        return getArray(key) ?? defaultValue
    }

    func getObject(_ key: String) -> [String: Any]? {
        return options[key] as? [String: Any]
    }

    func resolve() {
        invoke.resolve()
    }

    func resolve(_ data: [String: Any]) {
        invoke.resolve(data.mapValues { Optional($0) })
    }

    func reject(_ message: String, _ code: String? = nil, _ error: Error? = nil, _ data: [String: Any]? = nil) {
        invoke.resolve(PluginCall.rejection(message, code, data).mapValues { Optional($0) })
    }

    /// The marked result a rejection travels as
    static func rejection(_ message: String, _ code: String?, _ data: [String: Any]?) -> [String: Any] {
        var rejection: [String: Any] = ["message": message]
        if let code {
            rejection["code"] = code
        }
        if let data {
            rejection["data"] = data
        }
        return [rejectionKey: rejection]
    }

    func unimplemented() {
        unimplemented("not implemented")
    }

    func unimplemented(_ message: String) {
        reject(message, "UNIMPLEMENTED")
    }

    func unavailable() {
        unavailable("not available")
    }

    func unavailable(_ message: String) {
        reject(message, "UNAVAILABLE")
    }
}
