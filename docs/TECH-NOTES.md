# TECH-NOTES

移植で決めたこと・Capacitor 版と違う所・はまった所。設計の元は Fabloom の `docs/desktop/plans/T149-rc-on-tauri-mobile.md`（§3〜§5）。

## 1. 何をどこから写したか

| このリポジトリ                                                     | 元（RevenueCat/purchases-capacitor）                                                         | 写し方                                                                                                     |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `crates/purchases-tauri/guest-js/definitions.ts`                   | `src/definitions.ts`                                                                         | **そのまま**（1 字も変えない）                                                                             |
| `crates/purchases-tauri/guest-js/index.ts`                         | `src/index.ts`                                                                               | `registerPlugin` を Tauri の命令（`invoke`）に、callback を Channel に替える。エラーをそろえる所は同じ     |
| `crates/purchases-tauri/guest-js/web.ts`                           | `src/web.ts`                                                                                 | import だけ替える（`WebPlugin` は `web-plugin.ts` に写した）                                              |
| `crates/purchases-tauri/ios/Sources/PurchasesTauri/*.swift`        | `ios/Sources/RevenuecatPurchasesCapacitor/*.swift`                                           | `CAPPluginCall` を `PluginCall`（`Invoke` の包み）に替えるだけ。中で呼ぶ `CommonFunctionality` は同じ     |
| `crates/purchases-tauri/android/.../PurchasesPlugin.kt`            | `android/.../capacitor/PurchasesPlugin.kt`                                                   | `PluginCall`・`JSObject` を同じ形の自前のもの（`PluginCall.kt`）に替えるだけ。共通部品の関数は同じ        |
| `crates/purchases-tauri-ui/**`                                     | `purchases-capacitor-ui/**`                                                                  | 同じ。`definitions.ts` は `PluginListenerHandle` の import 1 行だけ替える                                  |
| `crates/*/src/*.rs`                                                | （Capacitor 本体の受け渡し）                                                                 | 口ごとに Rust の命令を 1 つ。中身は `run_mobile_plugin_async` への素通し                                   |
| `__tests__/errorNormalization`・`checkpoints`・`paywall` の試験    | `__tests__/errorNormalization.test.ts`・`checkpoints.test.ts`・`paywallErrorCallbacks.test.ts` | jest → vitest。Capacitor の偽物を Tauri の `invoke`・`addPluginListener` の偽物に替える                   |
| `ios/Tests`・`android/src/test`                                    | `ios/Tests/...`・`android/src/test/...`                                                      | 同じ中身を Tauri の `Invoke`・Channel で                                                                   |
| `apitesters/`                                                      | `apitesters/`・`purchases-capacitor-ui/apitesters/`                                          | import 先を `purchases-tauri`・`purchases-tauri-ui` に替えるだけ                                           |

- 元の版: purchases-capacitor **15.5.1**（最初の移植は 2026-11-13 の main `2161977`。14.1.0 の口。2026-12-13 に #10 で 15.2.0 の `configure` の設定 2 つを写した。v0.2.3 で 15.5.0 の checkpoint の追加〈§14〉を写した）
- 共通部品（`purchases-hybrid-common`）は 22.3.0（RevenueCat iOS 5.114.0・Android 11.11.0。purchases-capacitor 15.5.1 の固定は 22.2.1 だが、こちらは共通部品の最新に合わせる）。22.0.0 で Android の Amazon の店が別の部品（`purchases-hybrid-common-store-amazon`）に分かれ、purchases-capacitor 15.5.0 はそれを明示して入れる。purchases-tauri の `android/build.gradle.kts` も同じにした。iOS は SPM、Android は Maven、TS の型（`@revenuecat/purchases-typescript-internal-esm`）も同じ版。Capacitor 版のパッケージは少し古い版の型を連れてくるので、根の `package.json` の `overrides` で 1 版にそろえる
- `platformFlavor` は `"tauri"`、版は purchases-tauri の版（`0.1.0`）。RC のサーバーが知らない値をどう扱うかは RC に確かめていない（§7）

## 2. エラー: 目印つきの成功の返事（`__purchasesTauriStoreError`）

Swift・Kotlin は、断るときに Tauri の `reject` を使わず、`{ "__purchasesTauriStoreError": { code, message, data } }` を成功として返す。Rust（`src/error.rs` の `from_native`）がそれを見つけて、Capacitor 版と同じ `{ code, message, data }` のエラーに戻す。

- 理由 1: Tauri の iOS の `reject` は、`data` の中身を外側に混ぜて送る。共通部品のエラーの `data`（`ErrorContainer.info`）にも数の `code`（例 `1`）があるので、文字の番号（`"1"`）を上書きする。Rust（`ErrorResponse.code` は文字）が読めない
- 理由 2: Tauri の Rust の `run_mobile_plugin` は、失敗の返事から `code` と `message` しか残さない。Android は `data` の下に入れて送るが、同じく捨てられる
- 店のエラーだけでなく、プラグイン自身の断り（「Must provide ... parameter」・`UNIMPLEMENTED`・`UNAVAILABLE`・`NOT_SUPPORTED`・`PAYWALL_ERROR` など）も同じ道を通す。どの断りも Capacitor 版と同じ `code`・`message`・`data` がページに届く。`code`・`data` を付けない断りは、付けないまま届く（Capacitor 版と同じ）
- TS（`bridge.ts`）は、届いた `{ code, message, data }` を `PurchasesTauriException`（Capacitor の `CapacitorException` と同じ形の `Error`）にし、`normalizePurchasesError` で `PurchasesError` の欄を埋める（Capacitor 版の `index.ts` と同じ）
- 目印の名前は Rust・Swift・Kotlin の 3 か所にある。`__tests__/errorNormalization.test.ts` がそろっているかを見る

## 3. callback は Channel

Capacitor は `addCustomerInfoUpdateListener`・`setLogHandler` の呼び出しを生かしたまま（`keepAlive`）、何度も resolve する。Tauri にはこの形がないので、ページが Channel を作って `{ handler: Channel }` で渡し、Swift・Kotlin が Channel に送る。

- `addCustomerInfoUpdateListener` は `{ callbackId }` を返し、TS がその文字（Channel の id）を返す。`removeCustomerInfoUpdateListener({ listenerToRemove })` はその id で外す。直前の購読の状態があれば、足したときにすぐ送る（Capacitor 版と同じ。Kotlin の試験で確かめる）
- Android で設定の前に足すと、Capacitor 版はリスナーをエラーで呼ぶが、こちらは Promise が断る（エラーの中身は同じ）
- `setLogHandler` のハンドラーは型のとおり `(logLevel, message)` で呼ぶ。**Capacitor 版は実際には `({ logLevel, message })` の 1 つの引数で呼んでいる**（Capacitor の callback は返事の data をそのまま渡すため。型と食い違っている）。型に合わせた
- `setLogHandler` を 2 回呼ぶと、後のハンドラーだけが残る（Capacitor の Android 版と同じ。iOS 版は前の呼び出しも生かしたままだった）
- Rust の命令を通すと、Tauri はページの Channel を開かない（Rust の命令がない口を直接ネイティブに渡すときだけ開く）。`mobile.rs` の `open_channels` が同じことをする

## 4. どこで動くか（`__PURCHASES_TAURI__`）

- Rust のプラグインは、ページに `window.__PURCHASES_TAURI__ = { platform }`（`-ui` は `__PURCHASES_TAURI_UI__`）を入れる（`js_init_script`）。`ios`・`android` なら TS はネイティブを呼び、それ以外（PC の Tauri、プラグインを登録していないアプリ、素のブラウザ）は Capacitor 版の Web の見せかけ（`web.ts`）が答える。Capacitor の `registerPlugin(..., { web })` と同じ振る舞い
- PC の Rust の命令は `UNIMPLEMENTED` で断る（TS が呼ばないので、普通は届かない）
- `RevenueCatUI.checkpoint` の「iOS か Android でないと断る」も、この値で見る（Capacitor は `Capacitor.getPlatform()`）

## 5. 返り値

- Tauri は「何もない」を `null` で返す。`Promise<void>` などの口は `undefined` にそろえ、`getCurrentOfferingForPlacement`（型が `PurchasesOffering | null`）だけ `null` のまま返す
- それ以外の形は共通部品の JSON のまま（Rust は中を見ない）。`getCustomerInfo`・`restorePurchases`・`logOut` の `customerInfo`、`recordPurchase` の `transaction`、`getVirtualCurrencies` の `virtualCurrencies` などの包みも Capacitor 版のまま
- Android の `syncPurchases` は型（`Promise<void>`）と違い購読の状態を返す（Capacitor 版のまま）

## 6. そのまま写した癖

元の振る舞いを変えないため、次は直さずに写した。

- iOS の `PluginHelperExtensions.swift` の返金の結果は、ファイルの中の `private enum RefundRequestStatus` でなく RevenueCat の SDK の同じ名前の enum を使っている（別ファイルからは private が見えないため）
- Android の `-ui` は `call.reject("PAYWALL_ERROR", "...")` と、文と番号を逆に渡している所がある
- Capacitor の iOS 版が登録だけして中身のない 3 つ（`setFinishTransactions`・`addShouldPurchasePromoProductListener`・`removeShouldPurchasePromoProductListener`）は写していない。`definitions.ts` にもない（Android 版にもない）
- iOS の `configure` は、共通部品 20.9.0 以降で「古い」と印が付いた形（Capacitor 版と同じ引数）を呼ぶ。組むと警告が出る

## 7. Tauri に合わせて替えた所

- iOS の `-ui`: Capacitor の `hasListeners("onPurchaseInitiated")` は Tauri の `Plugin` にない。ページはリスナーか購入の処理（`purchaseLogic`）を渡すときに限って `onPurchaseInitiated` を聞く（`presentWithListenerSupport`）ので、`hasPaywallListener || hasPurchaseLogic` で代える
- Android の `-ui`: Customer Center の Activity は、Capacitor の `load()` で登録する `ActivityResultLauncher` でなく、Tauri の `startActivityForResult` と `@ActivityCallback` で開く（Tauri のプラグインは Activity が始まった後に読まれるため、`registerForActivityResult` を呼べない）
- Android の `onDestroy` は Tauri の `onDestroy(activity)`
- `-ui` の `setMockWebResults` は、ネイティブでは `UNIMPLEMENTED` で断る（Capacitor はネイティブに登録のない口をそう断る）
- ログの名前は `PurchasesCapacitor` → `PurchasesTauri`
- Rust の命令は async にし、`run_mobile_plugin_async` で待つ（購入は数分かかることがあり、同期の `run_mobile_plugin` だとその間 Rust のスレッドを止める）

## 8. 2 つのプラグインは同じ共通部品を静的に持つ

iOS の Tauri のプラグインは、それぞれが SPM の依存ごと 1 つの静的ライブラリになる。`purchases-tauri` と `purchases-tauri-ui` は、どちらも `purchases-hybrid-common`（と RevenueCat の SDK）を中に持つ。リンカーは同じシンボルを先に見つけた方から取るので、**2 つの版がずれると壊れる**。`__tests__/apiParity.test.ts` の「versions」が 4 か所（Swift 2・Gradle 2）と TS の型の版が 1 つにそろっているかを見る。上げるときは `scripts/follow-upstream.mjs` が 1 つの PR でまとめて上げる。

## 9. iOS の資源の束（`ios_resources.rs`）

SPM の部品の資源（RevenueCatUI のペイウォールの型・字体・訳、RevenueCat の訳・プライバシーの申告）は、`RevenueCat_RevenueCatUI.bundle` などの束になり、部品は実行のときにアプリの直下（`Bundle.main.resourceURL`）を探す。Tauri の iOS のプラグインは静的ライブラリとしてアプリにつながるだけで、Xcode は束をアプリにコピーしない。**そのままだと、ペイウォールを開いた瞬間に「unable to find bundle named RevenueCat_RevenueCatUI」でアプリが落ちる**（2026-11-14、シミュレーターで再現。試作は Customer Center しか開かなかったので気づかなかった）。

- Rust のコードはアプリの Xcode の組み立て（「Build Rust Code」）の中で組まれるので、プラグインの `build.rs` から Xcode の設定（`TARGET_BUILD_DIR`・`UNLOCALIZED_RESOURCES_FOLDER_PATH`）が見える。`ios_resources.rs` が、swift-rs が組んだ束をそこへコピーする。アプリの側の手入れは要らない
- Xcode の外の `cargo build` では何もしない。クリーンで消えたら組み直す（コピー先の `Info.plist` を `rerun-if-changed` に入れる）
- 2 つのプラグインに同じファイルを置く（crate は単独で公開するため、`include!` で隣の crate を読まない）。`apiParity` がそろっているかを見る
- Swift の入口（`@_cdecl` の `initPlugin`）は `public` にする。swift-rs は Release で組むので、`public` でないと記号がライブラリの内側に閉じ、アプリがつながらない（`init_plugin_purchases_tauri_ui` が見つからない）

- iOS の下限は 15。swift-rs は Swift のパッケージを `IPHONEOS_DEPLOYMENT_TARGET`（Tauri のアプリの `bundle.iOS.minimumSystemVersion`。Tauri の既定は 14.0、cargo だけで組むと 13.0）で組み、`Package.swift` の `.iOS(.v15)` より優先する。15 より低いと、iOS 15 からの部品（`PaywallProxy`・`trackCustomPaywallImpression` など）で組めない。Capacitor 版も iOS 15 以上が前提なので、アプリに 15.0 以上を書いてもらう（README）。CI も 15.0 で組む
- `Package.swift` には macOS の下限（10.15）も書く。SwiftPM は全部の平台を確かめ、書かないと macOS 10.13 になり、共通部品より低いと断る（Xcode 26 で発覚。Xcode 27 では出なかった）

## 10. 試験用アプリ（`examples/purchase-tester`）

- RC から商品とプランが返るのは、アプリの id が RC に登録したものと同じときだけ。このリポジトリでは Fabloom の `app.fabloom.mobile`（`src-tauri/tauri.fabloom.conf.json` を `-c` で重ねる）と、Fabloom の RC の公開の鍵（`.env`。コミットしない）で確かめた
- Android のデバッグ版は 150 MB を超え、エミュレーターの既定の容量に入らない。リリース版（R8 で約 17 MB）を開発用の鍵で署名して入れる（`scripts/android-install.sh`）
- リリース版のデータのフォルダは adb から読めないので、結果はログにも出す（`adb logcat -s purchase-tester`。`scripts/android-report.sh`）。iOS のシミュレーターは `xcrun simctl get_app_container` でデータのフォルダの `report.json` を読む

## 11. PC・ブラウザの browser mode（T13・v0.2.0）

- 元は react-native-purchases 11.0.3 の `src/browser/nativeModule.ts`（Web・Expo Go で使う「browser mode」）。中身は RC の `purchases-js-hybrid-mappings`（`PurchasesCommon`）で、ネイティブと同じ JSON を返す。版は `purchases-hybrid-common` と同じ（`apiParity` が見る。版を上げる流れも同時に上げる）
- 振り分け: `getPlatform()` が `web`（iOS・Android 以外）なら `browser.ts`。初めて使うときに読み込む（`import('./browser.js')`。purchases-js と Stripe の部品をアプリの本体の塊に入れない）。`setMockWebResults` を入れたときだけ Capacitor 版の見せかけ（`web.ts`）
- RN と違えた所: (1) 口の形は Capacitor 版（引数はオブジェクト 1 つ、`{ customerInfo }`）。(2) `purchaseSubscriptionOption` は、option の offering から package を引き、`optionIdentifier` で買う（RN は「Web では使えない」。Google Play の基本プランを選ぶ買い方をそのまま通すため）。(3) `overridePreferredUILocale`・`setEmail` を覚え、購入の画面の `selectedLocale`・`customerEmail` に渡す（RN は言語をブラウザ任せ、メールを渡さない）
- RN と同じ所: 復元は顧客の情報を読み直すだけ・試用の資格は「不明」・`addCustomerInfoUpdateListener` は id を返すが呼ばない・`canMakePayments` はいつも true・Web で意味のない口は断る（ここでは Capacitor の `UNIMPLEMENTED`）
- `purchasePackage` の後、RC の成功の画面が出て、利用者が［続ける］を押すと約束が戻る（hybrid-mappings は `skipSuccessPage` を渡さない）
- `purchases-tauri-ui` の browser mode（ペイウォール）はまだない

## 12. 鍵と店の選び分け（T14・v0.2.1）

- React Native のアプリは `Platform.OS` で鍵を選ぶが、ここでは SDK が選ぶ（2026-11-18 ユーザー「SDK に入れて」）。アプリにも共通の部品（app-platform）にも、端末で分ける所を残さないため
- `configure` は Capacitor 版の `apiKey` 1 つに加え、`apiKeys`（`APP_STORE`・`PLAY_STORE`・`RC_BILLING`。RC の `Store` の名前）を受ける。`toNativeArgs` で端末の店の鍵 1 つに直してから、ネイティブにも browser mode にも同じ形で渡す。鍵がなければ `UNAVAILABLE` で断る
- `getStore()`・`apiKeyFor()` は `Purchases` の外に出す（`Purchases` の口は Capacitor 版の 73 個のまま。`apiParity` が見る）。どちらも `getPlatform()`（Rust が差し込む印）から決まる


## 13. npm のアプリには GitHub Packages で渡す（T15）

- 2026-12-01 Mnemosyne Loom（npm）が読むために足した。README の `git+https://…#v0.2.1&path:/crates/purchases-tauri` は pnpm だけの書き方で、npm は `path:` を無視してリポジトリの根（`purchases-tauri-workspace`）を入れるため、`import 'purchases-tauri'` が解決しない
- `scripts/publish.sh <tag>`（`scripts/tag.sh` が tag を打ったあとに呼ぶ。2026-12-16 までは `publish.yml`）が tag の `crates/purchases-tauri` を `@org-408/purchases-tauri` として GitHub Packages（org の非公開）に公開する。GitHub Packages は scope つきの名前しか受けないので、**公開のときだけ**名前を書き換える（ソースの `package.json` は `purchases-tauri` のまま。Fabloom の git 依存・`apiParity` に影響しない）。版は tag と同じ（Cargo の tag と揃う）
- アプリは `"purchases-tauri": "npm:@org-408/purchases-tauri@<版>"`（npm のエイリアス）で読む。app-platform の peer `purchases-tauri` は、エイリアスのキーの名前で満たされる（空のプロジェクトで `npm ls` がエラーなしで、`node_modules/purchases-tauri` ができるのを確かめた）。tgz へのエイリアスは `aliases only work for registry deps` で失敗するので、必ず registry 経由
- 読むリポジトリごとに、パッケージの Manage Actions access で Read を足す（UI だけ。足し忘れると CI の `npm ci` が 403）。Rust 側は今までどおり git の tag と deploy key（1 つの鍵は 1 リポジトリにしか登録できないので、読むアプリごとに別の鍵）
- **2026-12-25 から、npm のアプリには印 `npm-v<版>` で渡す**（org-408/writer-server#167）。`scripts/npm-tag.sh` が、配るファイル（`dist-js`・`README.md`・`package.json`）だけを根に置いたコミットを作って印を付ける。アプリは `"purchases-tauri": "github:org-408/purchases-tauri#npm-v<版>"` で読む。名前の書き換えもエイリアスも要らない
  - 理由: GitHub Packages に書けるのは classic PAT か Actions の `GITHUB_TOKEN` だけ（公式の文書）。Actions は課金の側（支払いか上限）の理由で始まらず、PAT は増やさない。印なら、版を出す writer-server の GitHub App（この repo への push）だけで足りる
  - `scripts` は外す。npm は git から入れるとき `build` などがあると、依存を入れて組み立て直そうとする
  - 確かめた: npm 11 の `npm install`・`npm ci` で入り、`dist-js` は GitHub Packages の 0.2.5 と同じ
  - GitHub Packages の 0.2.1〜0.2.5 は残す。`scripts/publish.sh` は手で打つときだけ使う
- `purchases-tauri-ui` はまだ公開していない（使うアプリが出たら同じ形で足す）

## 14. checkpoint の presenter・エラーダイアログ・`hasEntitlement`（v0.2.3・purchases-capacitor 15.5.0）

- 15.5.0 で `purchases-capacitor-ui` に増えた口を、TypeScript・Rust の commands・permissions・Swift・Kotlin の全層に写した: `setPaywallPresenter`・`setErrorDialogFactory`・`hasEntitlement`・`CheckpointParams` の `paywallPresenter`・`errorDialogFactory`、ネイティブの `completePaywallPresentation`・`resolveErrorDialog`・`detachPaywallPresenter`・`detachErrorDialogFactory`（Tauri の command は snake_case。`apiParity` が 4 層の一致を見る）
- Capacitor のネイティブは、ページに listener が残っていない（リロード・checkpoint の終わり）ときの要求を、自分で答えて返す（`hasListeners`）。Tauri の plugin は Android の `hasListener(event)` だけがあり、iOS にはない。そこで **Android は `hasListener`、iOS は checkpoint の呼び出しごとの印（`attachedPresenters`・`attachedErrorDialogFactories`）** で同じことをする。印は `checkpoint` の引数（`useCustomPresenter`・`hasErrorDialogFactory`）で付け、`detach*`・checkpoint の通過で外す
- 差：Capacitor の `removeAllListeners()`（ページの遷移・リロードで橋が呼ぶ）に当たるものが Tauri の plugin にはなく、リロード時に `invalidateCheckpointPresentations()` は呼べない。呼ぶのは Android の `onDestroy` だけ。リロードで保留中の presenter の要求が宙に浮いたときの確かめは、実機の試験で（未確認）
- PHC 22.0.0 で Android の Amazon の店が `purchases-hybrid-common-store-amazon` に分かれた（破壊的）。purchases-capacitor 15.5.0 は明示して入れるので、purchases-tauri の `android/build.gradle.kts` にも同じ版で足した。purchases-tauri 自身の口は変わらない（足しただけ）ので、版は 0.2.2 → 0.2.3
- PHC 22.1〜22.2 で足された `configure` の `adTrackingEnabled`（Android・iOS）と Flow イベントの転送（`onFlowEvent`）は、purchases-capacitor 15.5.0 が口に出していないので、こちらも出していない
