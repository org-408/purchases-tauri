#!/usr/bin/env bash
# npm のアプリ（Mnemosyne Loom）が読む印 npm-v<版> を打って push する（docs/TECH-NOTES.md §13）。
# npm は git のリポジトリの中のフォルダを読めないので、crates/purchases-tauri の配るファイルだけを根に置いたコミットを作り、
# そこに印を付ける（develop の履歴とはつながらない）。scripts/tag.sh が v<版> を打ったあとに呼ぶ。手で打ってもよい。
#
#   scripts/npm-tag.sh v0.2.5
#
# 要るのは、この repo に push できることだけ（パッケージの置き場の鍵は要らない）。
# もうあれば打たない。中身が違うときは止める（出した印は動かさない）。
set -euo pipefail

DIR=crates/purchases-tauri

say() { printf '%s\n' "npm-tag: $*"; }
die() {
  printf '%s\n' "npm-tag: $*" >&2
  exit 1
}

[ $# -eq 1 ] || die "元の印を渡してください（例: scripts/npm-tag.sh v0.2.5）"
from="$1"
tag="npm-${from}"

root="$(git rev-parse --show-toplevel)"
cd "${root}"
git fetch -q origin --tags --force
sha="$(git rev-parse -q --verify "refs/tags/${from}^{commit}")" || die "印 ${from} がありません"

work="$(mktemp -d)"
trap 'rm -rf "${work}"' EXIT
# 配るときの package.json: npm は git から入れるとき build などの scripts があると組み立て直そうとするので外す
git show "${sha}:${DIR}/package.json" | node -e '
let s = "";
process.stdin.on("data", (d) => (s += d)).on("end", () => {
  const p = JSON.parse(s);
  if (`v${p.version}` !== process.argv[1]) {
    console.error(`npm-tag: 印 (${process.argv[1]}) と package.json の版 (v${p.version}) が違います`);
    process.exit(1);
  }
  delete p.scripts;
  delete p.devDependencies;
  delete p.repository?.directory;
  process.stdout.write(JSON.stringify(p, null, 2) + "\n");
});' "${from}" >"${work}/package.json"
export GIT_INDEX_FILE="${work}/index"
git read-tree --empty
git ls-tree -r "${sha}:${DIR}" -- dist-js README.md | git update-index --index-info
git update-index --add --cacheinfo "100644,$(git hash-object -w "${work}/package.json"),package.json"
git cat-file -e ":dist-js/index.js" || die "${from} に ${DIR}/dist-js/index.js がありません"
tree="$(git write-tree)"
unset GIT_INDEX_FILE

if git ls-remote --exit-code --tags origin "refs/tags/${tag}" >/dev/null 2>&1; then
  [ "$(git rev-parse "refs/tags/${tag}^{tree}")" = "${tree}" ] || die "印 ${tag} はもうありますが、中身が ${from} と違います"
  say "印 ${tag} はもうあるので打ちません"
  exit 0
fi
commit="$(git commit-tree "${tree}" -m "purchases-tauri ${from#v} for npm" -m "From ${sha}")"
# 手元の同じ名前の印は使わず、作ったコミットを直に出す（途中で落ちても、もう一度打てばよい）
git push -q origin "${commit}:refs/tags/${tag}"
say "印 ${tag} を push しました"
