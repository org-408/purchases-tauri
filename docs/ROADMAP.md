# ROADMAP

設計図は Fabloom の [T149-rc-on-tauri-mobile.md](https://github.com/org-408/fabloom/blob/develop/docs/desktop/plans/T149-rc-on-tauri-mobile.md)（§3 口の分析・§4 移植の作り・§5 試作）。Fabloom 側の作業は ROADMAP の T153。運用は [WORKFLOW.md](WORKFLOW.md)、移植で決めたことは [TECH-NOTES.md](TECH-NOTES.md)。

## Phase 0: 移植して v0.1.0 を出す

| #   | すること                                                                                                                                                                                                                                                                                                                   | 状態                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| T1  | `purchases-tauri`: purchases-capacitor（main `2161977`）の 73 個の口を、Rust の命令・既定の許可・Swift・Kotlin・TS に写す。共通部品 20.9.0                                                                                                                                                                                 | ✅                                         |
| T2  | `purchases-tauri-ui`: purchases-capacitor-ui の 7 個の口・ネイティブの 7 個・知らせ 15 種を写す                                                                                                                                                                                                                           | ✅                                         |
| T3  | 試験: 抜けを見張る試験（`apiParity`）・Capacitor 版の試験の写し（TS 3・Swift 1・Kotlin 1・apitesters）・Rust の単体                                                                                                                                                                                                       | ✅                                         |
| T4  | 試験用アプリ（`examples/purchase-tester`）で通す。Android（エミュレーター、Android 16）: 起動時の 68 手順・ペイウォールからの購入（ライセンステスターのテストカード）・ペイウォールの中の復元・復元・Customer Center・checkpoint・店のエラー（`6`・`22`）。iOS（シミュレーター、iOS 27）: 起動時の 66 手順・ペイウォール（購入の開始→キャンセル・中の復元）・Customer Center・checkpoint。iOS 実機（iPhone 17、開発用の署名）: 起動時の 66 手順（日本のストア）。途中で、iOS の資源の束がアプリに入らずペイウォールで落ちるのを見つけて直した（TECH-NOTES §9） | ✅ |
| T5  | README（英語）・ROADMAP・WORKFLOW・TECH-NOTES・CI・共通部品の版を上げる流れ                                                                                                                                                                                                                                                | ✅                                         |
| T6  | `v0.1.0`                                                                                                                                                                                                                                                                                                                   | ✅                                         |
| T6b | `Package.swift` に macOS の下限（10.15）を足す。SwiftPM は全部の平台を確かめ、書かないと macOS 10.13 になり、共通部品（10.15）より低くて組めない（develop の CI の Xcode で発覚。手元の Xcode 27 では通っていた）。`v0.1.1` | ✅ |
| T7  | iOS の実機（サンドボックス）で購入・復元・ペイウォール・Customer Center を通す（シミュレーターはサンドボックスにサインインできない。T149 §5.7）。試験用アプリはユーザーの iPhone に入れてあり、起動時の手順は通った。［buy］か［paywall］→ 購入で、サンドボックスのアカウントのパスワードはユーザーが入れる                                                                                                                | 未（ユーザーの iPhone で）                 |

## Phase 1: Fabloom が使う・公開する

| #   | すること                                                                                                                                                                                                                                                              | 状態 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| T8  | Fabloom が乗り換える: Tauri のモバイル化の後、`platform.ts` に `createStorePurchases(<purchases-tauri の Purchases>, 鍵)` を渡す（Fabloom の T153。このリポジトリの作業ではない）                                                                                     |      |
| T9  | RC に `platformFlavor: "tauri"` の扱いを確かめる（知らない値をどう数えるか）                                                                                                                                                                                         |      |
| T10 | iOS・Android を CI で組む（今は手元だけ。CI は Linux で Rust・TS。Mac の分は develop への push だけにする予定）。Maestro の e2e（purchases-capacitor の `e2e-tests/`）を写すか決める                                                                                 |      |
| T11 | 公開: crates.io（`purchases-tauri`・`purchases-tauri-ui`。`Cargo.toml` の `publish = false` を外す）と npm。要望の受け方を決める。RC に公式の包みとして引き取ってもらう道も（T149 §6）                                                                               | ✅ v0.2.6 |
| T12 | 共通部品の版を上げる PR を自動で作る流れ（`.github/workflows/follow-upstream.yml`。purchases-capacitor も追う。CI は流れが起こす。#7）を、マージまで自動にするか決める                                                     |      |
| T13 | PC・ブラウザでも本物で答える（#4）: react-native-purchases の browser mode（`src/browser/nativeModule.ts`）を Capacitor 版の口の形に写す（`guest-js/browser.ts`）。`purchaseSubscriptionOption`・言語・メールは RN と違えて通す。Fabloom T154 の D2 案 1（2026-11-18） | v0.2.0 |
| T14 | 鍵と店の選び分けも SDK に（2026-11-18 ユーザー「SDK に入れて」）: `configure({ apiKeys })`（RC の店の名前で全部の鍵を渡し、端末の店の鍵を取る）・`getStore()`・`apiKeyFor()`。アプリが端末で分ける所をなくす | v0.2.1 |
| T15 | npm のアプリ（Mnemosyne Loom #615）が読めるように、tag ごとに `@org-408/purchases-tauri` を GitHub Packages へ公開する（`publish.yml`。名前は公開のときだけ書き換える）。v0.2.1 は手で公開。2026-12-25 から印 `npm-v<版>` で渡す（TECH-NOTES §13） | ✅ |
| T17 | 上流の版の移植を自動にする（org-408/writer-server#169 の段階 1）: AI CLI が従う指示書 `scripts/port-upstream.md` と、移植の確かめ `scripts/port-checks.sh` | ✅ |

## 版

- v0.2.8: purchases-capacitor 15.5.2・purchases-hybrid-common 22.5.0（RevenueCat iOS 5.116.0・Android 11.12.0）に追いつく。版の固定の更新だけで、写すコードはない（口の変化なし。型は `FlowEvent` の項目と `PaywallInteractionEvent.event_id` の追加）
- v0.2.7: purchases-capacitor 15.5.2・purchases-hybrid-common 22.4.0（RevenueCat iOS 5.115.1・Android 11.11.1）に追いつく。版の固定の更新だけで、写すコードはない（口・型の変化なし）
- v0.2.6（T11）: crates.io と npm への最初の公開。`LICENSE` を各パッケージに同梱（コードの変化なし）
- v0.2.5: purchases-capacitor 15.5.1・purchases-hybrid-common 22.3.0（RevenueCat iOS 5.114.0・Android 11.11.0）に追いつく。版の固定の更新だけで、写すコードはない（口・型の変化なし）
- v0.2.3（#15）: purchases-capacitor 15.5.0・purchases-hybrid-common 22.2.0（RevenueCat iOS 5.114.0・Android 11.10.1）に追いつく。checkpoint の `paywallPresenter`・`errorDialogFactory`（`setPaywallPresenter`・`setErrorDialogFactory`）・`hasEntitlement`。Android は Amazon の店の部品を明示（TECH-NOTES §14）
- v0.2.4（#16）: purchases-hybrid-common 22.2.1（JS の対応表で logIn の利用者 ID を保つ不具合直し。RevenueCat iOS 5.114.0・Android 11.10.1 は同じ。口の変化なし）
- v0.2.2（#10）: purchases-capacitor 15.2.0・purchases-hybrid-common 21.8.0（RevenueCat iOS 5.108.0・Android 11.8.0）に追いつく。`configure` の `deviceIdentifierCollectionMode`・`dangerousSettings.forceAllowTestStoreInReleaseBuilds`
- v0.2.1（T14）: `configure({ apiKeys })`・`getStore()`・`apiKeyFor()`
- v0.2.0（T13）: PC・ブラウザで browser mode（RevenueCat Web Billing。purchases-js-hybrid-mappings 20.9.0）
- v0.1.1（T6b）: iOS の Swift パッケージに macOS の下限
- v0.1.0（T1〜T6）: purchases-capacitor main `2161977`（14.1.0 の口）・purchases-hybrid-common 20.9.0（RevenueCat iOS 5.103.0・Android 11.3.0）
