//! RevenueCat's paywalls and Customer Center for Tauri 2 on iOS and Android.
//!
//! A port of `@revenuecat/purchases-capacitor-ui` (in
//! [purchases-capacitor](https://github.com/RevenueCat/purchases-capacitor)): every method of its
//! `RevenueCatUIPlugin`, with the same names, arguments, results and paywall events. The work is RevenueCat's
//! [`purchases-hybrid-common`](https://github.com/RevenueCat/purchases-hybrid-common), called from the Swift and
//! Kotlin plugins in `ios/` and `android/` exactly as the Capacitor plugin calls it. Rust only passes each call
//! through.
//!
//! ```rust,ignore
//! tauri::Builder::default()
//!   .plugin(purchases_tauri::init())
//!   .plugin(purchases_tauri_ui::init())
//! ```
//!
//! It presents RevenueCat's own screens, so it needs `purchases-tauri` configured first, as the Capacitor plugin needs
//! `purchases-capacitor`. Allow the commands with `"purchases-tauri-ui:default"`, then use the TypeScript API
//! (`import { RevenueCatUI } from 'purchases-tauri-ui'`).

use tauri::{
  plugin::{Builder, TauriPlugin},
  Manager, Runtime,
};

#[cfg(desktop)]
mod desktop;
#[cfg(mobile)]
mod mobile;

mod commands;
mod error;

pub use error::{Error, Result};

#[cfg(desktop)]
pub use desktop::RevenueCatUI;
#[cfg(mobile)]
pub use mobile::RevenueCatUI;

/// The plugin's name: the Tauri plugin, its permissions (`purchases-tauri-ui:default`) and the npm package
pub const PLUGIN_NAME: &str = "purchases-tauri-ui";

/// The commands as (Tauri command, Swift / Kotlin method), in the order of purchases-capacitor-ui's native plugin
pub const COMMANDS: &[(&str, &str)] = commands::COMMANDS;

/// Where the plugin runs: the TypeScript side calls the native plugin on `ios` and `android`, and otherwise uses
/// the same stand-in as purchases-capacitor-ui on the web (`web.ts`)
pub fn platform() -> &'static str {
  if cfg!(target_os = "ios") {
    "ios"
  } else if cfg!(target_os = "android") {
    "android"
  } else {
    "desktop"
  }
}

/// Access to the plugin from Rust (`app.revenuecat_ui()`)
pub trait RevenueCatUIExt<R: Runtime> {
  fn revenuecat_ui(&self) -> &RevenueCatUI<R>;
}

impl<R: Runtime, T: Manager<R>> RevenueCatUIExt<R> for T {
  fn revenuecat_ui(&self) -> &RevenueCatUI<R> {
    self.state::<RevenueCatUI<R>>().inner()
  }
}

/// Initializes the plugin
pub fn init<R: Runtime>() -> TauriPlugin<R> {
  Builder::new(PLUGIN_NAME)
    .js_init_script(format!(
      "Object.defineProperty(window, '__PURCHASES_TAURI_UI__', {{ value: Object.freeze({{ platform: '{}' }}) }});",
      platform()
    ))
    .invoke_handler(commands::handler())
    .setup(|app, api| {
      #[cfg(mobile)]
      let ui = mobile::init(app, api)?;
      #[cfg(desktop)]
      let ui = desktop::init(app, api)?;
      app.manage(ui);
      Ok(())
    })
    .build()
}

#[cfg(test)]
mod tests {
  use super::*;

  /// snake_case as heck (and so Tauri) does it: getAppUserID → get_app_user_id
  fn snake(name: &str) -> String {
    let chars: Vec<char> = name.chars().collect();
    let mut out = String::new();
    for (i, c) in chars.iter().enumerate() {
      if i > 0 && c.is_ascii_uppercase() {
        let prev = chars[i - 1];
        let next_lower = chars.get(i + 1).is_some_and(|n| n.is_ascii_lowercase());
        if prev.is_ascii_lowercase() || (prev.is_ascii_uppercase() && next_lower) {
          out.push('_');
        }
      }
      out.push(c.to_ascii_lowercase());
    }
    out
  }

  #[test]
  fn commands_are_snake_case_of_their_methods() {
    for (command, method) in COMMANDS {
      assert_eq!(*command, snake(method), "{method}");
    }
  }

  #[test]
  fn every_command_once() {
    let mut names: Vec<_> = COMMANDS.iter().map(|(c, _)| *c).collect();
    names.sort();
    names.dedup();
    assert_eq!(names.len(), COMMANDS.len());
    assert_eq!(COMMANDS.len(), 11);
  }
}
