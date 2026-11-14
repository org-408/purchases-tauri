#!/usr/bin/env bash
# Signs the tester's release APK with the local debug key and installs it on the running emulator / device.
# (A debug build of the tester is over 150 MB: too big for a default emulator's storage.)
set -euo pipefail
cd "$(dirname "$0")/../examples/purchase-tester/src-tauri/gen/android/app/build/outputs/apk/universal/release"
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
"$BT/zipalign" -f -p 16 app-universal-release-unsigned.apk aligned.apk
"$BT/apksigner" sign --ks ~/.android/debug.keystore --ks-pass pass:android --key-pass pass:android \
  --ks-key-alias androiddebugkey --out purchase-tester.apk aligned.apk
adb install -r purchase-tester.apk
