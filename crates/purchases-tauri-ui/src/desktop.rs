use serde::de::DeserializeOwned;
use serde_json::Value;
use tauri::{plugin::PluginApi, AppHandle, Runtime, Webview};

pub fn init<R: Runtime, C: DeserializeOwned>(
  app: &AppHandle<R>,
  _api: PluginApi<R, C>,
) -> crate::Result<RevenueCatUI<R>> {
  Ok(RevenueCatUI(app.clone()))
}

/// RevenueCat's paywalls and Customer Center are the iOS and Android SDKs'. On desktop the TypeScript side never calls these commands:
/// like purchases-capacitor on the web, it uses its stand-in (`web.ts`)
pub struct RevenueCatUI<R: Runtime>(#[allow(dead_code)] AppHandle<R>);

impl<R: Runtime> RevenueCatUI<R> {
  pub async fn call(
    &self,
    _webview: &Webview<R>,
    method: &str,
    _args: Value,
  ) -> crate::Result<Value> {
    Err(crate::Error::Unimplemented(format!(
      "\"RevenueCatUI.{method}()\" is not implemented on desktop"
    )))
  }
}
