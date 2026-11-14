# apitesters

purchases-capacitor's `apitesters/` and `purchases-capacitor-ui/apitesters/`, with the imports pointed at `purchases-tauri` and
`purchases-tauri-ui`. `npm run apitest` type-checks them against the built packages: the API must accept the same calls
and give the same types as the Capacitor plugins.
