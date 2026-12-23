// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "purchases-tauri",
    platforms: [
        .iOS(.v15),
        // SwiftPM checks every platform: left out, macOS defaults to 10.13, below purchases-hybrid-common's 10.15
        .macOS(.v10_15),
    ],
    products: [
        .library(name: "purchases-tauri", type: .static, targets: ["purchases-tauri"]),
    ],
    dependencies: [
        .package(name: "Tauri", path: "../.tauri/tauri-api"),
        // RevenueCat's common layer, as purchases-capacitor uses it. It names the RevenueCat iOS SDK itself.
        // Always the latest release (follow-upstream.yml); purchases-tauri-ui uses the same version.
        .package(url: "https://github.com/RevenueCat/purchases-hybrid-common.git", exact: "22.2.0"),
    ],
    targets: [
        .target(
            name: "purchases-tauri",
            dependencies: [
                .byName(name: "Tauri"),
                .product(name: "PurchasesHybridCommon", package: "purchases-hybrid-common"),
            ],
            path: "Sources/PurchasesTauri"),
        .testTarget(
            name: "PurchasesTauriTests",
            dependencies: ["purchases-tauri"],
            path: "Tests/PurchasesTauriTests"),
    ]
)
