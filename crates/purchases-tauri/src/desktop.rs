use serde::de::DeserializeOwned;
use serde_json::Value;
use tauri::{plugin::PluginApi, AppHandle, Runtime, Webview};

pub fn init<R: Runtime, C: DeserializeOwned>(
  app: &AppHandle<R>,
  _api: PluginApi<R, C>,
) -> crate::Result<Purchases<R>> {
  Ok(Purchases(app.clone()))
}

/// RevenueCat's SDKs here are the iOS and Android ones. On desktop the TypeScript side never calls these commands:
/// like purchases-capacitor on the web, it uses its stand-in (`web.ts`)
pub struct Purchases<R: Runtime>(#[allow(dead_code)] AppHandle<R>);

impl<R: Runtime> Purchases<R> {
  pub async fn call(
    &self,
    _webview: &Webview<R>,
    method: &str,
    _args: Value,
  ) -> crate::Result<Value> {
    Err(crate::Error::Unimplemented(format!(
      "\"Purchases.{method}()\" is not implemented on desktop"
    )))
  }
}
