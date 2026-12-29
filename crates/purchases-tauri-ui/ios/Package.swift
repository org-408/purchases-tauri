// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "purchases-tauri-ui",
    platforms: [
        .iOS(.v15),
        // SwiftPM checks every platform: left out, macOS defaults to 10.13, below purchases-hybrid-common's 10.15
        .macOS(.v10_15),
    ],
    products: [
        .library(name: "purchases-tauri-ui", type: .static, targets: ["purchases-tauri-ui"]),
    ],
    dependencies: [
        .package(name: "Tauri", path: "../.tauri/tauri-api"),
        // RevenueCat's common layer, as purchases-capacitor uses it. It names the RevenueCat iOS SDK itself.
        // Always the latest release (follow-upstream.yml); purchases-tauri uses the same version.
        .package(url: "https://github.com/RevenueCat/purchases-hybrid-common.git", exact: "22.4.0"),
    ],
    targets: [
        .target(
            name: "purchases-tauri-ui",
            dependencies: [
                .byName(name: "Tauri"),
                .product(name: "PurchasesHybridCommonUI", package: "purchases-hybrid-common"),
            ],
            path: "Sources/PurchasesTauriUI"),
        .testTarget(
            name: "PurchasesTauriUITests",
            dependencies: ["purchases-tauri-ui"],
            path: "Tests/PurchasesTauriUITests"),
    ]
)
