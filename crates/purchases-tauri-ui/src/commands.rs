//! The commands. Each passes its arguments, as the page sent them, to the method of the same name in the
//! Swift / Kotlin plugin, and hands back what the plugin returns. The work is purchases-hybrid-common's.

use serde_json::Value;
use tauri::{
  ipc::{InvokeBody, Request},
  AppHandle, Runtime, Webview,
};

use crate::{Result, RevenueCatUIExt};

/// The arguments as the page sent them (the object purchases-capacitor's plugin receives)
fn args(request: &Request<'_>) -> Value {
  match request.body() {
    InvokeBody::Json(value) => value.clone(),
    InvokeBody::Raw(_) => Value::Object(Default::default()),
  }
}

macro_rules! commands {
  ($($name:ident => $method:literal),* $(,)?) => {
    $(
      #[tauri::command]
      pub(crate) async fn $name<R: Runtime>(
        app: AppHandle<R>,
        webview: Webview<R>,
        request: Request<'_>,
      ) -> Result<Value> {
        app.revenuecat_ui().call(&webview, $method, args(&request)).await
      }
    )*

    pub(crate) fn handler<R: Runtime>() -> impl Fn(tauri::ipc::Invoke<R>) -> bool + Send + Sync + 'static {
      tauri::generate_handler![$($name),*]
    }

    /// (command, method) — the Tauri command and the Swift / Kotlin method it calls
    #[allow(dead_code)]
    pub const COMMANDS: &[(&str, &str)] = &[$((stringify!($name), $method)),*];
  };
}

// purchases-capacitor-ui's native plugin (RevenueCatUIPlugin.swift's pluginMethods), in its order. Tauri hands the
// listener commands (register_listener, remove_listener) to the Swift / Kotlin plugin itself.
commands! {
  checkpoint => "checkpoint",
  complete_paywall_presentation => "completePaywallPresentation",
  resolve_error_dialog => "resolveErrorDialog",
  detach_paywall_presenter => "detachPaywallPresenter",
  detach_error_dialog_factory => "detachErrorDialogFactory",
  present_paywall => "presentPaywall",
  present_paywall_if_needed => "presentPaywallIfNeeded",
  present_customer_center => "presentCustomerCenter",
  resume_purchase_initiated => "resumePurchaseInitiated",
  resume_purchase_logic_purchase => "resumePurchaseLogicPurchase",
  resume_purchase_logic_restore => "resumePurchaseLogicRestore",
}
