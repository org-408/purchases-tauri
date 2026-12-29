# purchases-tauri

RevenueCat for Tauri 2 on iOS and Android: a port of
[`@revenuecat/purchases-capacitor`](https://github.com/RevenueCat/purchases-capacitor) on RevenueCat's
[`purchases-hybrid-common`](https://github.com/RevenueCat/purchases-hybrid-common). Every method of the Capacitor
plugin, with the same names, arguments, results and errors.

This folder is both the Rust crate (the Tauri plugin, with its Swift and Kotlin code) and the npm package (the
TypeScript API in `guest-js/`, built to `dist-js/`). See the [repository's README](https://github.com/org-408/purchases-tauri#readme) for installing and
using it, and `purchases-tauri-ui` for RevenueCat's paywalls and Customer Center.

MIT. Portions are derived from purchases-capacitor, © RevenueCat, Inc. (MIT).
