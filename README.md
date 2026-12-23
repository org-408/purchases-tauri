# purchases-tauri

Tauri 2 plugins for [RevenueCat](https://www.revenuecat.com/): the App Store and Google Play on iOS and Android, and
RevenueCat Web Billing on desktop and in a browser, through one API.

| Package              | Port of                                                                                 | What it does                                                    |
| -------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `purchases-tauri`    | [`@revenuecat/purchases-capacitor`](https://github.com/RevenueCat/purchases-capacitor) | Offerings, purchases, restores, customer info, attributes, ...  |
| `purchases-tauri-ui` | `@revenuecat/purchases-capacitor-ui`                                                    | RevenueCat's paywalls, the Customer Center and checkpoints      |

Each is a Rust crate (the Tauri plugin), a Swift package, an Android library and an npm package, all under the same
name.

- **The whole API, unchanged.** All 73 methods of `PurchasesPlugin` and the 7 of `RevenueCatUIPlugin`, with the same
  names, arguments, results, errors and paywall events. `definitions.ts` is purchases-capacitor's, as is. Code written
  for the Capacitor plugins runs with an import changed.
- **RevenueCat's own native layer.** The Swift and Kotlin plugins call
  [`purchases-hybrid-common`](https://github.com/RevenueCat/purchases-hybrid-common), the layer RevenueCat's Capacitor,
  React Native and Flutter SDKs share, exactly as the Capacitor plugin calls it. Only the bridge differs: Capacitor's
  plugin call is Tauri's `Invoke`, and Rust passes each call through. Always on the latest release of the common layer
  (now 22.2.1, with RevenueCat iOS 5.114.0 and Android 11.10.1).
- **One API on every platform, as React Native.** Off iOS and Android (a desktop webview, a plain browser) the same
  `Purchases` answers in react-native-purchases' "browser mode": a port of its browser module buys with RevenueCat's
  [Web Billing](https://www.revenuecat.com/docs/web/web-billing/overview) through RevenueCat's own
  `purchases-js-hybrid-mappings` (the layer React Native and Flutter use on the web), which shows the purchase screen
  over the page. The app does not branch on the platform: it passes the keys of every store (`apiKeys`), and the
  plugin takes the one for the store this device buys in (`getStore()`).
- **Checked against upstream.** A test reads the installed Capacitor packages and fails if any of their methods is
  missing from the TypeScript API, the Rust commands, the permissions, the Swift plugin or the Kotlin plugin.

Status: `v0.2.4`, not published to crates.io or npm yet. Tested on the iOS Simulator (iOS 27) and an Android emulator
(Android 16) with real RevenueCat offerings and Google Play test purchases (see [Testing](#testing)). The browser
mode has unit tests; its first app is Fabloom's desktop app (macOS, Web Billing sandbox).

This is not an official RevenueCat SDK.

## Requirements

- Tauri 2.12 or later
- iOS 15 or later, Android 7.0 (API 24) or later. Set `bundle.iOS.minimumSystemVersion` to `"15.0"` or later in
  `tauri.conf.json`: Tauri's default (14.0) is below what RevenueCat's paywalls and purchases-capacitor's code need,
  and the Swift code does not compile for it
- A RevenueCat project with the app's iOS and Android apps, and a Web Billing app for desktop and the web (their
  public SDK keys: `appl_…`, `goog_…`, `rcb_…`)

On desktop and in a plain browser the plugin answers in browser mode (above). Turn on `setMockWebResults` to get
purchases-capacitor's web stand-in instead (fixed results, handy for UI tests).

## Install

Until the packages are published, use the git tag.

```toml
# src-tauri/Cargo.toml
[dependencies]
purchases-tauri = { git = "https://github.com/org-408/purchases-tauri", tag = "v0.2.4" }
purchases-tauri-ui = { git = "https://github.com/org-408/purchases-tauri", tag = "v0.2.4" } # paywalls / Customer Center
```

```jsonc
// package.json (pnpm reads a package in a subfolder of a git repository)
"purchases-tauri": "git+https://github.com/org-408/purchases-tauri.git#v0.2.4&path:/crates/purchases-tauri",
"purchases-tauri-ui": "git+https://github.com/org-408/purchases-tauri.git#v0.2.4&path:/crates/purchases-tauri-ui"
```

npm apps (not pnpm) cannot read a package in a subfolder of a git repository (npm ignores `path:` and installs the
repository root). Read it from GitHub Packages instead: `scripts/publish.sh` (run by `scripts/tag.sh`) publishes each tag's
`crates/purchases-tauri` as `@org-408/purchases-tauri` (org-private; give the app's repository Read in the package's
"Manage Actions access"), and the app aliases it back to the name the code imports:

```jsonc
// .npmrc: @org-408:registry=https://npm.pkg.github.com
//         //npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
"purchases-tauri": "npm:@org-408/purchases-tauri@0.2.4"
```

The built JavaScript (`dist-js/`) is committed, so the npm packages need no build step.

Register the plugins on every target (the UI plugin presents RevenueCat's screens, so it needs `purchases-tauri` too).
On desktop the Rust side does nothing; the page answers in browser mode:

```rust
tauri::Builder::default()
  .plugin(purchases_tauri::init())
  .plugin(purchases_tauri_ui::init())
```

And allow their commands in a capability (`src-tauri/capabilities/*.json`). `default` allows every command, as the
Capacitor plugins expose every method:

```json
{ "permissions": ["core:default", "purchases-tauri:default", "purchases-tauri-ui:default"] }
```


## Use

The API is purchases-capacitor's, so its [documentation](https://www.revenuecat.com/docs/getting-started/installation/capacitor)
and its README apply. Import from `purchases-tauri` instead of `@revenuecat/purchases-capacitor`, and from
`purchases-tauri-ui` instead of `@revenuecat/purchases-capacitor-ui`.

```ts
import { getStore, LOG_LEVEL, Purchases, type PurchasesError } from 'purchases-tauri';
import { PAYWALL_RESULT, RevenueCatUI } from 'purchases-tauri-ui';

await Purchases.setLogLevel({ level: LOG_LEVEL.DEBUG });
// The keys of every store: the plugin takes the one for this device (App Store, Google Play, or Web Billing on
// desktop and the web). purchases-capacitor's one `apiKey` works too
await Purchases.configure({
  apiKeys: { APP_STORE: 'appl_...', PLAY_STORE: 'goog_...', RC_BILLING: 'rcb_...' },
  appUserID: 'user-123',
});
getStore(); // 'APP_STORE' | 'PLAY_STORE' | 'RC_BILLING': where this device buys

const { current } = await Purchases.getOfferings();
try {
  const { customerInfo } = await Purchases.purchasePackage({ aPackage: current!.availablePackages[0]! });
  console.log(customerInfo.entitlements.active);
} catch (e) {
  const error = e as PurchasesError;
  if (!error.userCancelled) console.error(error.code, error.readableErrorCode, error.message);
}

const id = await Purchases.addCustomerInfoUpdateListener((info) => console.log(info.activeSubscriptions));
await Purchases.removeCustomerInfoUpdateListener({ listenerToRemove: id });

const { result } = await RevenueCatUI.presentPaywallIfNeeded({ requiredEntitlementIdentifier: 'pro' });
if (result === PAYWALL_RESULT.PURCHASED) {
  // ...
}
await RevenueCatUI.presentCustomerCenter();
```

Rejections are `PurchasesError`s, as with Capacitor: an `Error` (here `PurchasesTauriException`, Capacitor's
`CapacitorException`) with `code` (RevenueCat's error number as a string, or a plugin code such as `UNIMPLEMENTED`),
`message`, `data`, `userInfo`, `readableErrorCode`, `underlyingErrorMessage` and `userCancelled`.

The calls are also available from Rust (`app.purchases().call(&webview, "getOfferings", args)`), though the JSON is
RevenueCat's and Rust does not model it.

### Differences from the Capacitor plugins

They are small and listed in [docs/TECH-NOTES.md](docs/TECH-NOTES.md). The ones an app may notice:

- `setLogHandler` calls the handler as its type says, `(logLevel, message)` (purchases-capacitor calls it with one
  `{ logLevel, message }` object). A second `setLogHandler` replaces the first.
- Methods that resolve nothing resolve `undefined`; `getCurrentOfferingForPlacement` resolves `null` for no offering.
- `RevenueCatUI.setMockWebResults` rejects with `UNIMPLEMENTED` on iOS and Android (as Capacitor does for a method its
  native plugin does not register).
- `platformFlavor` (what the SDK reports to RevenueCat) is `tauri`.
- Added so that an app never branches on the platform: `configure` also takes `apiKeys` (the key of every store, by
  RevenueCat's store names; the plugin takes this device's, and rejects with `UNAVAILABLE` when there is none),
  `getStore()` tells which store this device buys in, and `apiKeyFor(apiKeys)` says whether there is a key for it.
- Off iOS and Android the plugin answers in browser mode, where purchases-capacitor has only its web stand-in. As in
  react-native-purchases' browser mode: restoring reads the customer again, intro eligibility is unknown, the
  customer info listener is kept but not called, RevenueCat's success screen shows after a purchase, and the methods
  with no meaning on the web reject with `UNIMPLEMENTED`. Unlike it: `purchaseSubscriptionOption` buys (the option goes
  to Web Billing as `optionIdentifier`), and `overridePreferredUILocale` and `setEmail` set the purchase screen's
  language and email. `purchases-tauri-ui` has no browser mode yet.

## How it works

```
page (TypeScript)    Purchases.getOfferings()                        guest-js/index.ts: invoke('plugin:purchases-tauri|get_offerings', options)
Rust                 get_offerings command                           passes the options through (run_mobile_plugin_async)
Swift / Kotlin       PurchasesPlugin.getOfferings                    purchases-capacitor's code on Tauri's Invoke
RevenueCat           CommonFunctionality.getOfferings / getOfferings purchases-hybrid-common → RevenueCat's iOS / Android SDK
```

Off iOS and Android, `guest-js/index.ts` hands the call to `guest-js/browser.ts` (loaded on first use, so
purchases-js stays out of the app's main bundle), which calls `PurchasesCommon` from
`@revenuecat/purchases-js-hybrid-mappings` (the same release as `purchases-hybrid-common`).

A rejection travels back as a marked result (`__purchasesTauriStoreError`) because Tauri's bridges drop the `data` of
a rejection, where RevenueCat's error details are; Rust turns it back into `{ code, message, data }`.

On iOS each plugin's build script also copies the resource bundles of RevenueCat's Swift packages (paywall
templates, fonts, translations, privacy manifests) into the app: Xcode does not, since a Tauri plugin is a static
library.

Callbacks (`addCustomerInfoUpdateListener`, `setLogHandler`) are Tauri channels; the paywall's events are Tauri plugin
listeners (`register_listener`).

## Testing

```sh
npm ci
npm run verify        # format, build, types, apitesters (the Capacitor plugins' API tests), unit and parity tests
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
```

- `__tests__/apiParity.test.ts`: every method of the installed `@revenuecat/purchases-capacitor` and
  `-capacitor-ui` (exact versions in `package.json`) on every layer; the events; one release of
  purchases-hybrid-common in all four native build files and the TypeScript types
- `__tests__/errorNormalization.test.ts`, `checkpoints.test.ts`, `paywall.test.ts`: purchases-capacitor's tests on
  Tauri's bridge, and the channels
- `crates/purchases-tauri/ios/Tests`, `crates/purchases-tauri/android/src/test`: purchases-capacitor's Swift and Kotlin
  tests (rejections, the customer info listener)
- Rust: the marked rejection and the command names

### The tester app

[`examples/purchase-tester`](examples/purchase-tester) runs a suite of about 70 calls on start (configure, offerings,
products, customer info and its listener, every attribute setter, log in and out, the store's errors, the calls each
store does not support, ...) and writes the results to `report.json`. Buttons start the ones that open the store's or
RevenueCat's screens: buy, restore, paywalls, Customer Center, checkpoints, refunds.

RevenueCat returns offerings only to the app identifier registered in your project. Put your project's public keys in
`examples/purchase-tester/.env` (see `.env.example`) and your identifier in a config to merge (`-c`), as
`src-tauri/tauri.fabloom.conf.json` does for the project this was tested with:

```sh
cd examples/purchase-tester
# Android (a release build: a debug build is too big for a default emulator)
npx tauri android init --ci -c src-tauri/tauri.fabloom.conf.json
npx tauri android build --apk --target aarch64 -c src-tauri/tauri.fabloom.conf.json
../../scripts/android-install.sh && adb shell am start -n app.fabloom.mobile/.MainActivity
../../scripts/android-report.sh | python3 ../../scripts/show-report.py /dev/stdin
# iOS Simulator
npx tauri ios init --ci -c src-tauri/tauri.fabloom.conf.json
npx tauri ios build --debug --target aarch64-sim -c src-tauri/tauri.fabloom.conf.json
xcrun simctl install booted src-tauri/gen/apple/build/arm64-sim/purchase-tester.app
xcrun simctl launch booted app.fabloom.mobile
python3 ../../scripts/show-report.py "$(xcrun simctl get_app_container booted app.fabloom.mobile data)/Library/Application Support/app.fabloom.mobile/report.json"
```

Google Play test purchases need a license tester signed in to the Play Store on the emulator. App Store sandbox
purchases need a device (the Simulator cannot sign in to a sandbox account).

## Keeping up with RevenueCat

- `purchases-hybrid-common` is pinned exactly (as the Capacitor plugin does). Both plugins must use the same release
  (they link the same native code statically on iOS).
- Every day [`scripts/follow-upstream.sh`](scripts/follow-upstream.sh) (org-408/writer-server runs it) opens a pull request when
  purchases-hybrid-common or purchases-capacitor has a new release, moving the four native build files, the TypeScript
  types and the Capacitor packages together, with upstream's bridge diff in the body.
- When purchases-capacitor changes its plugins beyond the version, port the same change on that branch. A new method
  makes the parity test fail until it is ported; a new option does not, so read the diff.

## License

MIT. Portions are derived from purchases-capacitor, © RevenueCat, Inc., also MIT. See [LICENSE](LICENSE).
