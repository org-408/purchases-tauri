#!/usr/bin/env bash
# purchases-hybrid-common か purchases-capacitor に、まだ追っていない版が出ていれば、版の固定を動かすブランチ
# （scripts/follow-upstream.mjs）を push し、上流の橋渡しの差分を本文に入れた PR を開く（scripts/open-upstream-pr.mjs）。
# 差分が Swift / Kotlin のプラグインに求める直しは、そのブランチで手で写す（docs/WORKFLOW.md §6）。
# PR の無いブランチはやりかけ: 次の回が PR を開く。
#
# 2026-12-16 から GitHub Actions では回さない（従量課金を止めた。follow-upstream.yml はファイルだけ残して、定時では
# 動かない）。毎日 9:00（日本時間）に org-408/writer-server（apps/web/lib/upstream-follow.ts）が develop を取り出して
# この台本を回す。手で打ってもよい（今の作業ツリーには触らない。origin/develop を一時の worktree に取り出して動かす）。
# 鍵: GH_TOKEN（無ければ gh の資格）。
set -euo pipefail

BRANCH=develop
check=""
if [ "${1:-}" = "--check" ]; then
  check=1 # say what would be pushed and opened, without pushing or opening anything
fi

root="$(git rev-parse --show-toplevel)"
cd "${root}"
git fetch -q origin "+refs/heads/${BRANCH}:refs/remotes/origin/${BRANCH}"
work="$(mktemp -d)"
cleanup() {
  cd "${root}"
  git worktree remove --force "${work}/src" >/dev/null 2>&1 || true
  rm -rf "${work}"
}
trap cleanup EXIT
git worktree add -q --detach "${work}/src" "origin/${BRANCH}"
cd "${work}/src"
# 名前の無い箱（writer-server）でもコミットできるように
if [ -z "${GIT_AUTHOR_NAME:-}" ] && [ -z "$(git config user.name || true)" ]; then
  export GIT_AUTHOR_NAME='org-408-dep-keeper[bot]' GIT_COMMITTER_NAME='org-408-dep-keeper[bot]'
  export GIT_AUTHOR_EMAIL='355832165+org-408-dep-keeper[bot]@users.noreply.github.com' GIT_COMMITTER_EMAIL='355832165+org-408-dep-keeper[bot]@users.noreply.github.com'
fi
remote_branch() { git ls-remote --exit-code --heads origin "$1" >/dev/null 2>&1; }

node scripts/follow-upstream.mjs >"${work}/summary.md"
cat "${work}/summary.md"
if git diff --quiet; then exit 0; fi
title="chore(deps): follow $(head -1 "${work}/summary.md" | sed 's/ -> / → /g')"
phc="$(sed -n 's/.*purchases-hybrid-common.git", exact: "\([0-9.]*\)".*/\1/p' crates/purchases-tauri/ios/Package.swift)"
capacitor="$(node -p "require('./package.json').devDependencies['@revenuecat/purchases-capacitor']")"
branch="chore/upstream-phc-${phc}-capacitor-${capacitor}"
{
  tail -n +2 "${work}/summary.md"
  echo
  echo "CI は GitHub Actions では回らない（2026-12-16 から）。マージの前に、このブランチで手元 CI（\`/ci-local\`）を回す。"
} >"${work}/body.md"
if [ -n "${check}" ]; then
  echo "--check: would push ${branch} (exists on origin: $(remote_branch "${branch}" && echo yes || echo no)) and open: ${title}"
  git diff --stat
  exit 0
fi
if ! remote_branch "${branch}"; then
  npm install --package-lock-only --ignore-scripts --no-audit --no-fund
  git commit -qam "${title}"
  git push -q origin "HEAD:refs/heads/${branch}"
fi
node scripts/open-upstream-pr.mjs --base "${BRANCH}" --head "${branch}" --title "${title}" --body-file "${work}/body.md"
