// The same file is in both plugins (__tests__/apiParity.test.ts checks): a crate is published on its own

/// Puts the resource bundles of the Swift packages (RevenueCat's localizations, the paywall templates and fonts of
/// RevenueCatUI, the privacy manifests) into the app being built.
///
/// A Tauri iOS plugin is linked as a static library, so Xcode never copies the SPM resource bundles its package
/// builds, and RevenueCatUI stops the app the first time it looks for its bundle ("unable to find bundle named
/// RevenueCat_RevenueCatUI"). The Rust code is built from the app's Xcode build ("Build Rust Code"), so this sees
/// Xcode's settings and copies each bundle where `Bundle.main.resourceURL` points.
fn copy_ios_resource_bundles() {
  use std::{env, fs, path::PathBuf};

  println!("cargo:rerun-if-env-changed=TARGET_BUILD_DIR");
  println!("cargo:rerun-if-env-changed=UNLOCALIZED_RESOURCES_FOLDER_PATH");
  if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("ios") {
    return;
  }
  let (Some(build_dir), Some(resources)) = (
    env::var_os("TARGET_BUILD_DIR"),
    env::var_os("UNLOCALIZED_RESOURCES_FOLDER_PATH"),
  ) else {
    // A plain cargo build, outside Xcode: nothing to copy into
    return;
  };
  let destination = PathBuf::from(build_dir).join(resources);
  let products = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("swift-rs");
  for bundle in find_bundles(&products) {
    let target = destination.join(bundle.file_name().unwrap());
    copy_dir(&bundle, &target).unwrap_or_else(|e| panic!("copying {}: {e}", bundle.display()));
    // A clean build removes the copy: build again then
    println!("cargo:rerun-if-changed={}", target.join("Info.plist").display());
  }

  fn find_bundles(dir: &std::path::Path) -> Vec<PathBuf> {
    let mut found = Vec::new();
    let Ok(entries) = fs::read_dir(dir) else {
      return found;
    };
    for entry in entries.flatten() {
      let path = entry.path();
      // A symlink is not followed: an SPM checkout has some that point back up (RevenueCat's
      // `Tests/…/purchases-root -> ../../../`), which made this walk endless. A bundle is a real directory
      if !entry.file_type().is_ok_and(|t| t.is_dir()) {
        continue;
      }
      if path.extension().is_some_and(|e| e == "bundle") {
        found.push(path);
      } else {
        found.extend(find_bundles(&path));
      }
    }
    found
  }

  fn copy_dir(from: &std::path::Path, to: &std::path::Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
      let entry = entry?;
      let path = entry.path();
      if entry.file_type()?.is_dir() {
        copy_dir(&path, &to.join(entry.file_name()))?;
      } else {
        fs::copy(&path, to.join(entry.file_name()))?;
      }
    }
    Ok(())
  }
}
