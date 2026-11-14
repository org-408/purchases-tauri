use serde::{ser::SerializeMap, Serialize, Serializer};
use serde_json::Value;

pub type Result<T> = std::result::Result<T, Error>;

/// The key the Swift / Kotlin plugin marks a rejection with. The plugin resolves `{ [key]: { code, message, data } }`
/// instead of rejecting, because neither bridge keeps a rejection whole:
/// - Tauri's iOS `reject` spreads `data` over the top level, where the info of RevenueCat's error (its own integer
///   `code`) overwrites the string `code`
/// - Rust's `run_mobile_plugin` keeps only `code` and `message` of a rejection
///
/// [`from_native`] turns it back into the error purchases-capacitor rejects with.
#[cfg_attr(desktop, allow(dead_code))]
pub const REJECTION_KEY: &str = "__purchasesTauriStoreError";

#[derive(Debug, thiserror::Error)]
pub enum Error {
  /// A rejection by the Swift / Kotlin plugin, in purchases-capacitor's shape. For the store's errors (RevenueCat's
  /// `ErrorContainer`) `code` is the number as a string and `data` its info; the plugin's own rejections carry a
  /// code such as `UNIMPLEMENTED`, or none.
  #[error("{message}")]
  Rejected {
    code: Option<String>,
    message: String,
    data: Option<Value>,
  },
  /// The command has no implementation here (desktop: the TypeScript side uses its web stand-in instead)
  #[error("{0}")]
  Unimplemented(String),
  #[cfg(mobile)]
  #[error(transparent)]
  PluginInvoke(#[from] tauri::plugin::mobile::PluginInvokeError),
}

/// The plugin's answer: the marked rejection back as [`Error::Rejected`], anything else as the result
#[cfg_attr(desktop, allow(dead_code))]
pub fn from_native(value: Value) -> Result<Value> {
  let Some(rejection) = value.get(REJECTION_KEY) else {
    return Ok(value);
  };
  Err(Error::Rejected {
    code: rejection
      .get("code")
      .and_then(Value::as_str)
      .map(str::to_owned),
    message: rejection
      .get("message")
      .and_then(Value::as_str)
      .unwrap_or_default()
      .to_owned(),
    data: rejection.get("data").filter(|d| !d.is_null()).cloned(),
  })
}

/// The page gets `{ code, message, data }`, what purchases-capacitor rejects with (`CapacitorException`), and the
/// TypeScript side fills in the rest of `PurchasesError` from it (`normalizePurchasesError`)
impl Serialize for Error {
  fn serialize<S: Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
    let mut map = serializer.serialize_map(None)?;
    match self {
      Error::Rejected {
        code,
        message,
        data,
      } => {
        if let Some(code) = code {
          map.serialize_entry("code", code)?;
        }
        map.serialize_entry("message", message)?;
        if let Some(data) = data {
          map.serialize_entry("data", data)?;
        }
      }
      Error::Unimplemented(message) => {
        map.serialize_entry("code", "UNIMPLEMENTED")?;
        map.serialize_entry("message", message)?;
      }
      #[cfg(mobile)]
      Error::PluginInvoke(tauri::plugin::mobile::PluginInvokeError::InvokeRejected(r)) => {
        if let Some(code) = &r.code {
          map.serialize_entry("code", code)?;
        }
        map.serialize_entry("message", r.message.as_deref().unwrap_or_default())?;
      }
      #[cfg(mobile)]
      Error::PluginInvoke(e) => {
        map.serialize_entry("message", &e.to_string())?;
      }
    }
    map.end()
  }
}

#[cfg(test)]
mod tests {
  use super::*;
  use serde_json::json;

  #[test]
  fn a_result_passes_through() {
    let value = json!({ "customerInfo": { "originalAppUserId": "abc" } });
    assert_eq!(from_native(value.clone()).unwrap(), value);
    assert_eq!(from_native(Value::Null).unwrap(), Value::Null);
  }

  #[test]
  fn a_store_error_comes_back_whole() {
    let info = json!({
      "code": 1,
      "message": "Purchase was cancelled.",
      "readableErrorCode": "PURCHASE_CANCELLED",
      "readable_error_code": "PURCHASE_CANCELLED",
      "underlyingErrorMessage": "",
      "userCancelled": true,
    });
    let error = from_native(json!({
      REJECTION_KEY: { "code": "1", "message": "Purchase was cancelled.", "data": info.clone() }
    }))
    .unwrap_err();
    // what purchases-capacitor's Swift and Kotlin reject with: code as a string, the info under data
    assert_eq!(
      serde_json::to_value(&error).unwrap(),
      json!({ "code": "1", "message": "Purchase was cancelled.", "data": info })
    );
  }

  #[test]
  fn a_plugin_rejection_without_code_or_data() {
    let error = from_native(json!({
      REJECTION_KEY: { "message": "Purchases must be configured before calling this function" }
    }))
    .unwrap_err();
    assert_eq!(
      serde_json::to_value(&error).unwrap(),
      json!({ "message": "Purchases must be configured before calling this function" })
    );
    let error = from_native(json!({
      REJECTION_KEY: { "code": "UNIMPLEMENTED", "message": "This functionality is not available in iOS", "data": null }
    }))
    .unwrap_err();
    assert_eq!(
      serde_json::to_value(&error).unwrap(),
      json!({ "code": "UNIMPLEMENTED", "message": "This functionality is not available in iOS" })
    );
  }

  #[test]
  fn unimplemented() {
    assert_eq!(
      serde_json::to_value(Error::Unimplemented("no".into())).unwrap(),
      json!({ "code": "UNIMPLEMENTED", "message": "no" })
    );
  }
}
