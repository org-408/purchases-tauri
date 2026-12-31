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
- 版を上げた変更を develop にマージしたセッションが、この機械で `scripts/tag.sh` を打つ。origin/develop の先頭（そのマージのコミット）に annotated tag `v<版>` を付けて push し、続けて `scripts/npm-tag.sh` で npm のアプリ向けの印 `npm-v<版>` を打つ（もうあれば何もしない）。版が揃っていなければ止まる
- 2026-12-16 から GitHub Actions（`auto-tag.yml`・`publish.yml`・`follow-upstream.yml`）は使わない（従量課金を止めた）。ファイルだけ残して、push・定時では動かないようにしてある。crates.io・npm への公開（`release.yml`。§3）だけは GitHub Actions で行う

## 3. 公開

- 2026-12-27 に 0.2.6 から crates.io・npm に公開した（名前は `purchases-tauri`・`purchases-tauri-ui`）。リポジトリも公開
- 上流の移植で上がった版は、人の手なしで公開まで進む（2026-12-31 ユーザーの決定）。org-408/writer-server が印を打ったあと `release.yml` を `publish=true` で始め、結果をメールで知らせる。落ちたら PR にも理由とやり直し方を書く
- 手で上げた版を出すとき（毎回ユーザーの OK を取る。同じ版は消せない・上書きできない）:
  1. 印を打つ前に、この機械で `cargo publish --workspace --dry-run`。梱包した中身だけで組み立つかを見る（公開用のワークフローは組み立てをしない）
  2. 印を打ったら空打ち: `gh workflow run release.yml -R org-408/purchases-tauri -f tag=v<版>`
  3. 公開: 同じ命令に `-f publish=true` を足す。もう出ている分は飛ばすので、途中で落ちたらもう一度打てばよい
- `.github/workflows/release.yml` は Trusted Publishing で出す（トークンを置かない・パスキーの承認が要らない）。試験はしない。2026-12-16 に止めたのは CI で、公開の仕事は対象の外。admob-tauri・purchases-tauri・firebase-tauri で同じ中身なので、直すときは 3 つ一緒に
- **初回だけ、登録がまだ要る（2026-12-31 の時点で未登録）**。npm は登録してから 2 日以内に 1 回公開しないと無効になるので、次の版が出たときに行う。登録が無いあいだは、自動の公開は crates.io の鍵を取る段で止まり、何も出ない。登録したら下の 3 を打つ。値はどれも Owner `org-408`・Repository `purchases-tauri`・Workflow `release.yml`・Environment は空
  - npm（`purchases-tauri`・`purchases-tauri-ui` のそれぞれ）: パッケージの Settings → Trusted publishing。Allowed actions で `npm publish` も選ぶ（既定は段階公開だけで、そのままだと落ちる）。本人のパスキーの承認が要る
  - crates.io（`purchases-tauri`・`purchases-tauri-ui` のそれぞれ）: クレートの Settings → Trusted Publishing
  - 登録が済んで 1 回出せたら、この項目を書き直す。登録の前に出すときは、印を取り出して `cargo publish -p <クレート>`・`npm publish -w <パッケージ>`（npm は 1 つずつパスキーの承認）
- `publish.yml` は別のもの（GitHub Packages の `@org-408/purchases-tauri` 向け。使っていない）
- `LICENSE` は各パッケージにも同じものを置く。直すときは一緒に直す

## 4. アプリからの参照

[README の Install](../README.md#install)。pnpm のアプリは git の tag（`path:` つき）で、npm のアプリは印 `npm-v<版>` で読む（TECH-NOTES §13。Mnemosyne Loom は v0.2.2 まで GitHub Packages の `@org-408/purchases-tauri` を読んでいて、次に版を上げるときに移る）。公開する前は gh の資格情報で読んでいた（Cargo は `.cargo/config.toml` に `[net] git-fetch-with-cli = true`。CI は deploy key。tauri-ai-cli と同じ）。TS は組み立てたもの（`dist-js/`）をコミットに含める。CI で古くないかを見る。

## 5. 検証

マージの前に:

- `cargo fmt --all --check`・`cargo clippy --workspace --all-targets -- -D warnings`・`cargo test --workspace`
- `npm run verify`（整形・組み立て・型・apitesters・単体と抜けの試験）
- Swift・Kotlin を変えたとき: iOS・Android 向けに組む（`cargo check -p purchases-tauri --target aarch64-apple-ios-sim`）、Kotlin の単体試験（試験用アプリの `gen/android` で `./gradlew :purchases-tauri:testDebugUnitTest`）、Swift の単体試験（`crates/*/ios` で `xcodebuild test`。README）
- 口の振る舞いを変えたとき: 試験用アプリで iOS・Android を通す（README の Testing）

## 6. RC の新しい版を取り込む（設計図 §4.5）

1. 毎日 9:00（日本時間）に org-408/writer-server（`apps/web/lib/upstream-follow.ts`。GitHub App は org-408-dep-keeper）が develop を取り出して `scripts/follow-upstream.sh` を回す。`scripts/follow-upstream.mjs` が `purchases-hybrid-common` か purchases-capacitor の新しい版を見つけたら、ブランチを push して PR を作る（Swift 2・Gradle 2・TS の型と js mappings・`package.json` の Capacitor 版と `overrides` を同時に。本文に受け口の差分）。PR には CI が付かない。手で回すときは `scripts/follow-upstream.sh`（`--check` なら push も PR もせず、何をするかだけ言う）。2026-12-16 までは `.github/workflows/follow-upstream.yml`
2. 2026-12-24 から、その PR の移植・マージ・tag・公開は自動。org-408/writer-server（`apps/web/lib/upstream-port/`）が 1 時間ごとに PR を探し、Xcode Cloud の Mac（org-408/kit-port-host）で移植して確かめ、org-408/dep-keeper の決まりと校閲役の AI が判定する。止める理由が無ければ、`Port-Job:` の行を持つコミットを積んで `local-ci` の印を付け、develop にマージして `scripts/tag.sh` を回す（続けて `scripts/npm-tag.sh`）。そのあと crates.io・npm に公開する（§3）。写すコードが無い版上げでは、こちらの版は上がらず、マージだけして tag は打たない
   - 確かめが落ちた・決まりか校閲役が止めた・途中で develop が進んだときは、PR を開いたまま、理由をコメントとメールで知らせる。そのときは下の 3〜5 を手で行い、マージの前にそのブランチで手元 CI（`/ci-local`）を回す（受け口の Swift を変えたら手元で iOS を組む）
   - bot 以外のコミットがある PR には手を出さない。人が引き取るときは、そのブランチに push する
3. 口が増えた・消えたら `apiParity` が落ちる。**設定の引数が増えたのは落ちない**ので、差分を読む
4. Capacitor 版の受け口（`PurchasesPlugin.swift`・`.kt`・`RevenueCatUIPlugin.*`・`index.ts`）に版の番号以外の変更があったら、同じ差分をこちらに写す（`git diff <前の版> <新しい版> -- src ios android purchases-capacitor-ui/src purchases-capacitor-ui/ios purchases-capacitor-ui/android`）
5. 自動の移植が読む指示書は `scripts/port-upstream.md`、移植の確かめは `bash scripts/port-checks.sh`（`ci.yml` の中身を段ごとに回す。走らせ役は org-408/dep-keeper の `scripts/port.mjs`）。層・版の場所・確かめが変わったら、この 2 つも直す
