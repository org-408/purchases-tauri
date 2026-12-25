---
upstream:
  - "@revenuecat/purchases-capacitor"
  - "@revenuecat/purchases-capacitor-ui"
  - "@revenuecat/purchases-typescript-internal-esm"
  - "@revenuecat/purchases-js-hybrid-mappings"
---

# purchases-tauri の移植の指示書

このキットは、RevenueCat の Capacitor のプラグイン（`@revenuecat/purchases-capacitor` と `-ui`）を Tauri 2 に移植したもの。ネイティブの仕事は共通部品 `purchases-hybrid-common`（PHC）がして、こちらは橋渡し（TypeScript・Rust・Swift・Kotlin）だけを持つ。**口の名前・引数・返り値・エラー・知らせは、Capacitor 版と同じにする。** 上流にない口は足さない。上流の癖もそのまま写す。

はじめに `docs/TECH-NOTES.md`（写し方の決まりと、Capacitor 版と違う所）と `__tests__/apiParity.test.ts`（抜けを見張る試験）を読む。

## 1. 上流の差分の読み方

4 つの上流の役割:

| 上流 | 何が分かるか |
| --- | --- |
| `purchases-capacitor` / `-ui` | 移植元。口・橋渡しの処理・ネイティブの依存 |
| `purchases-typescript-internal-esm` | 口で使う型・enum・エラーの正規化（版は PHC と同じ） |
| `purchases-js-hybrid-mappings` | iOS・Android 以外で答える `guest-js/browser.ts` が呼ぶ層（版は PHC と同じ） |

npm の中身には、TypeScript の元のソース（`src/`）・上流の試験・apitesters は入っていない。次を読む。

- `dist/esm/*.d.ts`: 型・口・説明のコメント
- `dist/esm/*.js`: enum や定数の値と、TypeScript 側の処理（コンパイル後の JavaScript。TypeScript に書き戻す）
- `ios/Sources/`・`android/src/main/`: ネイティブの橋渡し
- `android/build.gradle`・`Package.swift`・`package.json`: 依存と版
- 型の package は `dist/*.d.ts`、js mappings は `dist/index.d.ts`（`.js` は圧縮された生成物なので読まない）

先に変わったファイルの一覧を作り、1 つずつ「写す」「こちらには当たらない（理由）」に分ける。版の数字の行だけの変化（上流のネイティブの `PLUGIN_VERSION` / `platformVersion` など）は写さない（こちらは purchases-tauri の版を伝える）。

## 2. 層と置き場所

`purchases-capacitor` → `crates/purchases-tauri/`:

| 上流 | こちら | 写し方 |
| --- | --- | --- |
| `dist/esm/definitions.d.ts`・`definitions.js` | `guest-js/definitions.ts` | 上流の `src/definitions.ts` と同じ形にする（中身は変えない。`export declare enum` は `export enum` に戻し、値は `.js` から取る。コメントも写す） |
| `dist/esm/index.js`・`index.d.ts` | `guest-js/index.ts` | §3 の置き換えをして写す |
| `dist/esm/web.js`・`web.d.ts` | `guest-js/web.ts` | import だけ替える |
| `dist/esm/` のそのほかの `.js` | `guest-js/` の同じ名前の `.ts`（無ければ作り、`index.ts` から出す） | |
| `ios/Sources/RevenuecatPurchasesCapacitor/PurchasesPlugin.swift` | `ios/Sources/PurchasesTauri/PurchasesPlugin.swift` | |
| `…/PluginHelperExtensions.swift`・`PropertySetterPluginExtensions.swift` | 同じ名前 | |
| `…/CAPPluginCallExtensions.swift` | `PluginCallExtensions.swift` | |
| `android/src/main/java/com/revenuecat/purchases/capacitor/PurchasesPlugin.kt` | `android/src/main/java/com/org408/purchases/tauri/PurchasesPlugin.kt` | |

`purchases-capacitor-ui` → `crates/purchases-tauri-ui/`:

| 上流 | こちら |
| --- | --- |
| `dist/esm/definitions.*` | `guest-js/definitions.ts`（`PluginListenerHandle` の import 1 行だけ違う） |
| `dist/esm/index.js`・`web.js`・そのほかの `.js` | `guest-js/` の同じ名前の `.ts` |
| `ios/Sources/RevenuecatPurchasesCapacitorUI/*.swift` | `ios/Sources/PurchasesTauriUI/` の同じ名前 |
| `android/src/main/java/com/revenuecat/purchases/capacitor/ui/*.kt` | `android/src/main/java/com/org408/purchases/tauri/ui/` の同じ名前 |

- 上流に新しいファイルができたら、こちらにも同じ名前で作る
- Rust（`src/`）は上流に当たるものがない。口ごとに 1 つの命令で、引数をそのまま Swift / Kotlin に渡し、返り値をそのまま返す
- `guest-js/browser.ts`（元は react-native-purchases の browser mode）・`guest-js/store.ts`（`apiKeys`・`getStore()`）・`ios_resources.rs` は、上流の Capacitor 版に当たるものがない。上流の型・mappings・口が変わったときに、合わせて直す

## 3. 橋渡しで置き換える型

iOS（Swift）:

| Capacitor | こちら |
| --- | --- |
| `CAPPlugin`・`CAPBridgedPlugin` | Tauri の `Plugin`。`pluginMethods` の一覧は写さない（`@objc public func 名前(_ invoke: Invoke)` が呼ばれる） |
| `CAPPluginCall` | `PluginCall`（`PluginCall.swift`。`Invoke` の包み）。足りない getter は Capacitor と同じ振る舞いで足す |
| `call.reject` / `unimplemented` / `unavailable` | `PluginCall` の同じ名前（目印つきの成功で返す。TECH-NOTES §2。`invoke.reject` は使わない） |
| 生かしておく呼び出し（`keepAlive`） | Tauri の `Channel`（TECH-NOTES §3） |
| `notifyListeners` | `trigger`（`-ui` は同じ名前の包みがある） |
| `hasListeners` | iOS の Tauri の `Plugin` にはない。ページが呼び出しの引数で「聞いている」と伝え、Swift はそれを覚える |

Android（Kotlin）:

| Capacitor | こちら |
| --- | --- |
| `@CapacitorPlugin` | `@TauriPlugin` |
| `@PluginMethod fun x(call: PluginCall)` | `@Command` の次の行に `fun x(invoke: Invoke)`。中の先頭で `val call = PluginCall(invoke)` |
| `PluginCall`・`JSObject`・`JSArray` | 各 crate の `PluginCall.kt` の同じ名前。足りないものはそこに足す |
| `context`・`activity` | コンストラクタの `activity` |
| `notifyListeners` / `hasListeners(event)` | `trigger` / `hasListener(event)` |
| `registerForActivityResult`（`ActivityResultLauncher`） | `startActivityForResult` と `@ActivityCallback`（TECH-NOTES §7） |
| `handleOnDestroy` | `onDestroy(activity)` |
| 生かしておく呼び出し | Tauri の `Channel` |

TypeScript:

| Capacitor | こちら |
| --- | --- |
| `registerPlugin` | `createNativePlugin`（`invokeCommand`。`bridge.ts`） |
| `CapacitorException`・`ExceptionCode` | `PurchasesTauriException`・`ExceptionCode`（`bridge.ts`） |
| `Capacitor.getPlatform()`・`isNativePlatform()` | `getPlatform()`（`bridge.ts`） |
| `addListener`・`PluginListenerHandle` | `addPluginListener`・`web-plugin.ts` |
| `WebPlugin` | `web-plugin.ts` |

- TypeScript の相対 import は `.js` を付ける
- Tauri は「何もない」を `null` で返す。型が `T | null` の口は `index.ts` の `RESOLVES_NULL` に足す（ほかは `undefined` にそろえる）
- callback・listener を引数に取る口は、`index.ts` で `Channel` を作って渡す。Rust の `mobile.rs` の `open_channels` は引数の一番上の値だけを開くので、深い所に `Channel` を置かない

## 4. 増えたときに触る場所

### 口（`purchases-tauri`）

1. `guest-js/definitions.ts`
2. `guest-js/commands.ts`（順番は `definitions.ts` の口の順）
3. `guest-js/index.ts`（callback・`null`・引数の変換がある口だけ）
4. `guest-js/web.ts`
5. `guest-js/browser.ts`（js mappings に当たる口があれば呼ぶ。Web で意味がなければ、ほかの口と同じく `UNIMPLEMENTED` で断る）
6. `src/commands.rs`（`snake_case => "camelCase"`。同じ順）
7. `build.rs` の `COMMANDS`（同じ順）
8. `permissions/default.toml`（`allow-…`。同じ順）
9. Swift のプラグイン
10. Kotlin のプラグイン
11. `apitesters/purchases-tauri/`（新しい口・型・引数を型の検査に足す）
12. `__tests__/`（新しい振る舞いの試験。`__tests__/` と `ios/Tests`・`android/src/test` の書き方にならう）

### ネイティブの口（`purchases-tauri-ui`）

上の場所の `-ui` のもの。`index.ts` は `RevenueCatUINativePlugin` の型と `createNativePlugin` の両方に足す。`build.rs` と `default.toml` は、`register_listener`・`remove_listener` より前に置く。ネイティブの口（`pluginMethods`）と、ページに見せる口（`definitions.ts`）は数が違ってよい（上流と同じにする）。

### 数の期待値

`__tests__/apiParity.test.ts` の口の数（`toHaveLength`）と、各 crate の `src/lib.rs` の `every_command_once` の数は、上流の新しい版の口の数に正確に合わせる（下げるのは、上流が口を消したときだけ）。

### 引数・設定の項目

`apiParity` では落ちないので、差分をよく読む。Rust はそのまま通すので、直すのは `definitions.ts`（型の package の型なら不要）・`index.ts`・`web.ts`・`browser.ts`（mappings が受けるとき）・Swift・Kotlin（`call` から読んで共通部品に渡す）・apitesters。`configure` の項目は `store.ts` の型がそのまま引き継ぐ。

### イベント

- `-ui`: Swift の `notifyListeners`・Kotlin の `notifyListeners`・`index.ts` の `addListener`。許可の追加は要らない（`register_listener` がある）。`apiParity` が iOS・Android のイベント名を上流と比べる
- `purchases-tauri`: 知らせは `Channel` で渡す（customer info の listener と同じ形）

### 生成物

`permissions/autogenerated/`・`permissions/schemas/`（`cargo` の組み立てで作り直される）と `dist-js/`（`npm run verify` で作り直される）はコミットに含む。消した口やファイルの生成物が残っていたら消す。

## 5. native の依存

上流の `android/build.gradle` と `Package.swift` に合わせる。

- Gradle: 上流の `dependencies` の RevenueCat などの座標と版を、対応する crate の `android/build.gradle.kts` に（`-ui` のものは `-ui` に）。上流の Capacitor のための設定（`:capacitor-android`・AGP や Kotlin の版・`compileSdk`・Java の版）は写さない
- SPM: 上流の `Package.swift` の依存と `.product` を、対応する crate の `ios/Package.swift` に。`capacitor-swift-pm` と Cordova は写さない
- 上流が下限の OS（`minSdk`・`platforms` の iOS）を上げたら、こちらも上げ、README の Requirements も直す。iOS の下限が 15.0 を超えるときは、`scripts/port-checks.sh` の値が古くなるので、最後の報告に書く
- npm の依存が `package.json` の `dependencies` に増え、こちらの TypeScript が使うなら、対応する crate の `package.json` に同じ版で足す

## 6. 版の数字

移植して `crates/` を変えたら、purchases-tauri の版を必ず上げる。次を**全部同じ数字**にする。

1. `Cargo.toml` の `[workspace.package] version`
2. `package.json`（根）の `version`
3. `crates/purchases-tauri/package.json` の `version`
4. `crates/purchases-tauri-ui/package.json` の `version` と `peerDependencies` の `purchases-tauri`
5. `examples/purchase-tester/package.json` の `dependencies` の `purchases-tauri`・`purchases-tauri-ui`（試験用アプリ自身の `version` は変えない）
6. `crates/purchases-tauri/ios/Sources/PurchasesTauri/PurchasesPlugin.swift` の `platformVersion`
7. `crates/purchases-tauri/android/src/main/java/com/org408/purchases/tauri/PurchasesPlugin.kt` の `PLUGIN_VERSION`
8. `crates/purchases-tauri/guest-js/version.ts` の `PLUGIN_VERSION`
9. `README.md`（§8）

そのあと作り直す。

- `npm install --package-lock-only --ignore-scripts --no-audit --no-fund`（`package-lock.json`）
- `cargo check --workspace`（`Cargo.lock`）
- `cargo metadata --manifest-path examples/purchase-tester/src-tauri/Cargo.toml --format-version 1`（試験用アプリの `Cargo.lock`）
- `npm run verify`（`dist-js/version.*`）

`apiParity` の「versions」と「platformFlavor」が、そろっているかを見る。

### 版の上げ幅の目安

公開するまでは `v0.x.y`（`docs/WORKFLOW.md` §2）。

- **x を上げる**（y は 0）: アプリが壊れる変更。口・型・イベントが消える／名前が変わる、引数や返り値の形が変わる、下限の OS が上がる
- **y を上げる**: 直しと足し。共通部品だけの更新、口・引数の追加

## 7. PHC（`purchases-hybrid-common`）だけが上がったとき

`purchases-capacitor` の版が同じで、型と js mappings だけに差分があるとき。版の固定は追いかけの PR が済ませている。

1. 固定がそろっているかを目で見る: 2 つの `ios/Package.swift` の `exact:`、2 つの `android/build.gradle.kts` の `com.revenuecat.purchases:purchases-hybrid-common*` の座標の**全部**（`apiParity` が数えるのは一部）、crate の `package.json` の型と js mappings、根の `package.json` の `overrides`
2. 型の package の差分を読む: `guest-js` の型の検査、`browser.ts` の返り値の見分け（`is…`）、エラーの正規化に響くか
3. js mappings の `dist/index.d.ts` の差分を読む: `browser.ts` が呼ぶ `PurchasesCommon` の引数・返り値が変わっていれば直す
4. Swift / Kotlin が組めなければ、呼び方を新しい PHC に合わせる（口の振る舞いは変えない）
5. **上流の Capacitor 版が口に出していない PHC の新しい機能は、こちらも出さない**
6. 版（§6。y を上げる）と文書（§8）を直す

## 8. README・ROADMAP・TECH-NOTES

`README.md`（英語）:

- `Status:` の版、Install の `tag = "v…"`・`#v…`・`#npm-v…`（「Versions up to 0.2.5 are also in GitHub Packages」の版は上げない）
- 「How it works」より前の箇条書きの PHC の版と RevenueCat の SDK の版、口の数
- 振る舞いが Capacitor 版と違う所ができたら「Differences from the Capacitor plugins」
- 下限の OS が変わったら「Requirements」
- `crates/*/README.md` は、書いてあることが変わるときだけ

`docs/ROADMAP.md`（日本語）:

- 「## 版」の節に 1 行足す（新しい版を上に）: `- vX.Y.Z: 何の版に追いついたか（PHC と RevenueCat の SDK の版）。何を写したか`

`docs/TECH-NOTES.md`（日本語）:

- §1 の「元の版」と「共通部品」の行を新しい版に
- Capacitor 版のとおりにできず違う形にした所・はまった所があれば、末尾に節を足す（番号は最後の節の次）

RevenueCat の iOS / Android の SDK の版は、PHC の版ごとに決まる。§9 の確かめを通したあと、次で読む。

- iOS: `crates/purchases-tauri/ios/Package.resolved` の `purchases-ios-spm` の版
- Android: `~/.gradle/caches/modules-2/files-2.1/com.revenuecat.purchases/purchases-hybrid-common/<PHC の版>/*/*.pom` の `purchases` の版

読めなければ、数字を推測せず、最後の報告に「SDK の版は未確認」と書く。

## 9. 確かめ

`bash scripts/port-checks.sh`。中身は `.github/workflows/ci.yml` と同じ（npm・cargo・iOS と Android の組み立て・gradle の試験・Swift の試験）。
