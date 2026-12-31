#!/usr/bin/env bash
# 移植の確かめ。org-408/dep-keeper の scripts/port.mjs が移植のあとに回す（writer-server#169）。手でも回せる。
#
#   bash scripts/port-checks.sh
#
# 何を確かめるかの正本は .github/workflows/ci.yml（止めてあるが、中身はここに残っている）。
# 道具（node・cargo と rustup の target・gradle・JDK・ANDROID_HOME・Xcode・iPhone のシミュレータ）は入っている前提で、
# ここでは入れない。無ければその段は fail（飛ばさない）。
# 段が落ちても次の段へ進み、最後に段ごとの行「PORT_CHECK<TAB>名前<TAB>pass|fail<TAB>秒」を出す。全段 pass なら exit 0。
# macOS の bash 3.2 で動くこと。
set -u

root="$(git rev-parse --show-toplevel)" || exit 1
cd "${root}" || exit 1

# ci.yml の ios の job の env（アプリが bundle.iOS.minimumSystemVersion に書く下限。README）
IOS_TARGET=15.0

results=""
failed=0

# step <名前> <コマンド...>
step() {
  local name="$1" start result
  shift
  printf '\n==> %s\n' "${name}"
  start=${SECONDS}
  if ("$@" </dev/null); then
    result=pass
  else
    result=fail
    failed=1
  fi
  printf '==> %s: %s\n' "${name}" "${result}"
  results="${results}$(printf 'PORT_CHECK\t%s\t%s\t%s' "${name}" "${result}" "$((SECONDS - start))")"$'\n'
}

# ci.yml の android の job の gradle の 2 つ（片方が落ちても、もう片方も回す）
gradle_checks() {
  local rc=0
  gradle -p crates/purchases-tauri/android testDebugUnitTest || rc=1
  gradle -p crates/purchases-tauri-ui/android compileDebugKotlin || rc=1
  return "${rc}"
}

# ci.yml の ios の job の「purchases-capacitor's Swift test」
swift_test() {
  local picked device state rc=0
  # ほかが使っていないシミュレータを取る: 起動していない iPhone を先に、素の名前（"iPhone …"）を先に
  picked="$(xcrun simctl list devices available -j | python3 -I -c '
import json, sys
devices = json.load(sys.stdin)["devices"]
phones = [x for k, v in devices.items() if "iOS" in k for x in v if "iPhone" in x["name"]]
if not phones:
    sys.exit("no available iPhone simulator")
phones.sort(key=lambda x: (x["state"] != "Shutdown", not x["name"].startswith("iPhone ")))
print(phones[0]["udid"], phones[0]["state"])
')" || return 1
  device="${picked% *}"
  state="${picked#* }"
  echo "simulator: ${device} (${state})"
  (cd crates/purchases-tauri/ios &&
    IPHONEOS_DEPLOYMENT_TARGET="${IOS_TARGET}" xcodebuild test -scheme purchases-tauri -destination "id=${device}" -quiet) || rc=1
  # この段で起こしたシミュレータは落とす（回すたびに起動したままのものが増えないように）
  if [ "${state}" = Shutdown ]; then
    xcrun simctl shutdown "${device}" >/dev/null 2>&1 || true
  fi
  return "${rc}"
}

step npm-ci npm ci
step npm-verify npm run verify
step cargo-fmt cargo fmt --all --check
step cargo-clippy cargo clippy --workspace --all-targets -- -D warnings
step cargo-test cargo test --workspace
# 梱包した中身だけで組み立つ。このあと人の手なしで公開まで進むので、ここで見る（release.yml は組み立てをしない）。
# --allow-dirty: 移植はコミットの前に確かめる
step cargo-package cargo publish --workspace --dry-run --locked --allow-dirty
# Swift のプラグインが組める（Tauri の Swift パッケージ ios/.tauri もここでできる。swift-test の前に要る）
step swift-ios env "IPHONEOS_DEPLOYMENT_TARGET=${IOS_TARGET}" cargo check --workspace --target aarch64-apple-ios-sim
# Tauri の Android ライブラリ android/.tauri がここでできる（gradle の前に要る）
step cargo-android cargo check --workspace --target aarch64-linux-android
step gradle gradle_checks
step swift-test swift_test

printf '\n%s' "${results}"
exit "${failed}"
