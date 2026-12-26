# purchases-tauri-ui

RevenueCat's paywalls, Customer Center and checkpoints for Tauri 2 on iOS and Android: a port of
`@revenuecat/purchases-capacitor-ui` (in [purchases-capacitor](https://github.com/RevenueCat/purchases-capacitor)) on
RevenueCat's [`purchases-hybrid-common`](https://github.com/RevenueCat/purchases-hybrid-common). Every method and event
of the Capacitor plugin, with the same names and shapes. It needs `purchases-tauri` (configure RevenueCat with it
first).

This folder is both the Rust crate (the Tauri plugin, with its Swift and Kotlin code) and the npm package (the
TypeScript API in `guest-js/`, built to `dist-js/`). See the [repository's README](https://github.com/org-408/purchases-tauri#readme).

MIT. Portions are derived from purchases-capacitor, © RevenueCat, Inc. (MIT).
