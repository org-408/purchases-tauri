// The commands: the methods purchases-capacitor-ui's native plugin registers (RevenueCatUIPlugin.swift's pluginMethods),
// in its order, and Tauri's listener commands (the paywall's events: addListener in guest-js/index.ts).
// Keep in step with src/commands.rs, guest-js/commands.ts and permissions/default.toml (__tests__/apiParity.test.ts checks).
const COMMANDS: &[&str] = &[
  "checkpoint",
  "complete_paywall_presentation",
  "resolve_error_dialog",
  "detach_paywall_presenter",
  "detach_error_dialog_factory",
  "present_paywall",
  "present_paywall_if_needed",
  "present_customer_center",
  "resume_purchase_initiated",
  "resume_purchase_logic_purchase",
  "resume_purchase_logic_restore",
  "register_listener",
  "remove_listener",
];

include!("ios_resources.rs");

fn main() {
  tauri_plugin::Builder::new(COMMANDS)
    .android_path("android")
    .ios_path("ios")
    .build();
  copy_ios_resource_bundles();
}
