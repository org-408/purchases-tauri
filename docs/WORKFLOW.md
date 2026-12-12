# 運用（ブランチ・PR・版）

`org-408/tauri-ai-cli` と同じ（arachne-lattice の規約 `~/GitHub/arachne-lattice/docs/WORKFLOW.md` に従う）。ここにはこのリポジトリで読み替える所だけ書く。

## 1. ブランチと PR

- `develop` が統合点（既定のブランチ）。作業は `develop` から `feature/T<n>-<説明>` を切り、`develop` へ PR。1 タスク = 1 ブランチ = 1 PR。タスクの番号は [ROADMAP.md](ROADMAP.md)
- マージは merge commit で（`gh pr merge <n> --merge`）
- **`main` は持たない**。出した版は tag（`v<版>`）で表す。アプリは tag を指して読む
- PR 本文: Summary・主な変更・ROADMAP の進み・Test plan・「TECH-NOTES 追記: あり（§N）／不要（理由）」
- 課金に関わる変更（購入・復元・エラーの形）は `**REVIEW NEEDED**` を付けて人に回す

## 2. 版

- `vX.Y.Z`。公開するまでは `v0.x.y`。壊れる変更は x、直しと足しは y
- `Cargo.toml`（`workspace.package.version`）・3 つの `package.json`・Swift と Kotlin の `platformVersion`（`PurchasesPlugin.swift`・`PurchasesPlugin.kt`。RC に伝える版）を同じにする。`__tests__/apiParity.test.ts` が見る
- 版を上げた変更が develop に入ると、`.github/workflows/auto-tag.yml` がそのマージのコミットに annotated tag `v<版>` を付ける

## 3. 公開（まだしない）

- crates.io・npm の名前は `purchases-tauri`・`purchases-tauri-ui`（2026-11-14 に空いていた）。リポジトリも非公開のまま
- 公開するとき: `Cargo.toml` の `publish = false` を外し、`cargo publish -p purchases-tauri` → `-ui`、`npm publish -w purchases-tauri` → `-ui`。`LICENSE` を各パッケージにも入れる

## 4. アプリからの参照

[README の Install](../README.md#install)。pnpm のアプリは git の tag（`path:` つき）で、npm のアプリ（Mnemosyne Loom）は GitHub Packages の `@org-408/purchases-tauri` を `npm:` のエイリアスで読む（`.github/workflows/publish.yml` が tag ごとに公開。TECH-NOTES §13）。private の間は gh の資格情報で読む（Cargo は `.cargo/config.toml` に `[net] git-fetch-with-cli = true`。CI は deploy key。tauri-ai-cli と同じ）。TS は組み立てたもの（`dist-js/`）をコミットに含める。CI で古くないかを見る。

## 5. 検証

マージの前に:

- `cargo fmt --all --check`・`cargo clippy --workspace --all-targets -- -D warnings`・`cargo test --workspace`
- `npm run verify`（整形・組み立て・型・apitesters・単体と抜けの試験）
- Swift・Kotlin を変えたとき: iOS・Android 向けに組む（`cargo check -p purchases-tauri --target aarch64-apple-ios-sim`）、Kotlin の単体試験（試験用アプリの `gen/android` で `./gradlew :purchases-tauri:testDebugUnitTest`）、Swift の単体試験（`crates/*/ios` で `xcodebuild test`。README）
- 口の振る舞いを変えたとき: 試験用アプリで iOS・Android を通す（README の Testing）

## 6. RC の新しい版を取り込む（設計図 §4.5）

1. `.github/workflows/follow-upstream.yml`（毎日。`scripts/follow-upstream.mjs`）が、`purchases-hybrid-common` か purchases-capacitor の新しい版を見つけたら PR を作る（Swift 2・Gradle 2・TS の型と js mappings・`package.json` の Capacitor 版と `overrides` を同時に。本文に受け口の差分）。CI は Mac の分を除いて流れが起こす。iOS は develop に入ってから組まれるので、受け口の Swift を変えたときは手元で組む
2. 口が増えた・消えたら `apiParity` が落ちる。**設定の引数が増えたのは落ちない**ので、差分を読む
3. Capacitor 版の受け口（`PurchasesPlugin.swift`・`.kt`・`RevenueCatUIPlugin.*`・`index.ts`）に版の番号以外の変更があったら、同じ差分をこちらに写す（`git diff <前の版> <新しい版> -- src ios android purchases-capacitor-ui/src purchases-capacitor-ui/ios purchases-capacitor-ui/android`）
