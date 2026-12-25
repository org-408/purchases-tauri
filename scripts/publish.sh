#!/usr/bin/env bash
# tag の crates/purchases-tauri を、npm のアプリ（Mnemosyne Loom）向けに `@org-408/purchases-tauri` として
# GitHub Packages（org の非公開）に出す（docs/TECH-NOTES.md）。2026-12-16 から GitHub Actions の publish.yml を使わない
# （従量課金を止めた）。2026-12-25 から scripts/tag.sh はこれを呼ばない（scripts/npm-tag.sh の印を npm から読む）。
# GitHub Packages の版を読むアプリが残っている間、要るときだけ手で打つ。
#
#   scripts/publish.sh v0.2.2             その tag を出す（もう出ていれば何もしない）
#   scripts/publish.sh --dry-run v0.2.2   出さずに npm publish --dry-run まで
#
# - 出すのは tag のコミットそのもの（一時の worktree に取り出す。今の作業ツリーの変更は入らない）
# - 名前は公開のときだけ書き換える（ソースの package.json は purchases-tauri のまま）。版は tag と同じ
# - 鍵: NODE_AUTH_TOKEN（無ければ `gh auth token`。write:packages が要る）。値は画面にもファイルにも出さない
set -euo pipefail

NAME=@org-408/purchases-tauri
DIR=crates/purchases-tauri

say() { printf '%s\n' "publish: $*"; }
die() {
  printf '%s\n' "publish: $*" >&2
  exit 1
}

dry=""
if [ "${1:-}" = "--dry-run" ]; then
  dry=1
  shift
fi
[ $# -ge 1 ] || die "出す tag を渡してください（例: scripts/publish.sh v0.2.2）"
tag="$1"

root="$(git rev-parse --show-toplevel)"
cd "${root}"
git fetch -q origin --tags --force
git rev-parse -q --verify "refs/tags/${tag}^{commit}" >/dev/null || die "tag ${tag} がありません"
version="$(git show "refs/tags/${tag}:${DIR}/package.json" | node -e 'let s="";process.stdin.on("data",(d)=>(s+=d)).on("end",()=>console.log(JSON.parse(s).version))')"
[ "v${version}" = "${tag}" ] || die "tag (${tag}) と ${DIR}/package.json の版 (v${version}) が違います"

if [ -z "${NODE_AUTH_TOKEN:-}" ]; then
  NODE_AUTH_TOKEN="$(gh auth token)"
fi
export NODE_AUTH_TOKEN
work="$(mktemp -d)"
cleanup() {
  cd "${root}"
  git worktree remove --force "${work}/src" >/dev/null 2>&1 || true
  rm -rf "${work}"
}
trap cleanup EXIT
# 鍵は npm が読むときに環境から入れる（ファイルには ${NODE_AUTH_TOKEN} の字のまま書く）
printf '%s\n' '@org-408:registry=https://npm.pkg.github.com' '//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}' >"${work}/npmrc"
export NPM_CONFIG_USERCONFIG="${work}/npmrc"

published() { [ "$(npm view "${NAME}@${version}" version 2>/dev/null || true)" = "${version}" ]; }
if published && [ -z "${dry}" ]; then
  say "${NAME}@${version} はもう出ています。何もしません"
  exit 0
fi

git worktree add -q --detach "${work}/src" "refs/tags/${tag}"
cd "${work}/src/${DIR}"
npm pkg set "name=${NAME}" publishConfig.registry=https://npm.pkg.github.com
if [ -n "${dry}" ]; then
  npm pack --dry-run
  say "--dry-run: ${NAME}@${version} は出していません$(published && echo '（この版はもう出ています）')"
  exit 0
fi
npm publish
published || die "出したはずの ${NAME}@${version} が npm view で見えません"
say "${NAME}@${version} を出しました（npm view で確かめた）"
