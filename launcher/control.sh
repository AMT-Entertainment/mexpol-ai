#!/bin/bash
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
export GIT_TERMINAL_PROMPT=0 GH_PROMPT_DISABLED=1 GH_NO_UPDATE_NOTIFIER=1
export GIT_SSH_COMMAND='ssh -o BatchMode=yes -o ConnectTimeout=15'
cd "$(dirname "$0")/.."
repo=AMT-Entertainment/mexpol-ai
fail(){ echo "$*" >&2; exit 1; }
[[ "$(git remote get-url --push origin)" == "git@github.com:$repo.git" ]] || fail "Check the GitHub remote for this copy."
[[ "$(git branch --show-current)" == main ]] || fail "Switch this project to main first."
case "$1" in
 preview)
 git status --short --untracked-files=all
 ;;
 sync|build)
 [[ "$(gh repo view "$repo" --json visibility --jq .visibility)" == PRIVATE ]] || fail "Sync requires the private Mexpol repository."
 git fetch --quiet origin main
 if ! git merge-base --is-ancestor origin/main HEAD; then
   [[ -z "$(git status --porcelain)" ]] || fail "Remote changes found. Reconcile local changes before syncing."
   git merge --ff-only origin/main
 fi
 if [[ -n "$(git status --porcelain)" ]]; then
   git add -A
   if git diff --cached --name-only | grep -Ei '(^|/)(auth|vault|state|machine-drafts)\.json$|\.(pdf|docx|xlsx|zip|dmg|exe|jpeg|jpg|mov|wav)$' ; then
     fail "Check the staged documents. Commit intentional files separately in Git."
   fi
   if git grep --cached -IlE 'gsk_[[:alnum:]]{25,}|gh[pousr]_[[:alnum:]]{30,}|----[-]BEGIN .*PRIVATE KEY-----' -- ; then
     fail "A possible credential was detected. Remove it before syncing."
   fi
   git commit -qm "Sync Mexpol AI $(date '+%Y-%m-%d %H:%M')"
 fi
 git push --quiet origin main
 if [[ "$1" == build ]]; then
   bash launcher/release.sh
 else
   echo "Synced $(git rev-parse --short HEAD) with GitHub."
 fi
 ;;
 status)
 gh run list -R "$repo" -w desktop.yml -L 1 --json number,status,conclusion,url --jq '.[] | "Build #\(.number) · \(if .conclusion == "" then .status else .conclusion end)\n\(.url)"'
 ;;
 download)
 id=$(gh release view -R "$repo" --json tagName --jq .tagName)
 [[ "$id" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "No completed release yet."
 dest="$PWD/Installers/$id/Release"
 if [[ ! -d "$dest" ]]; then
   mkdir -p "$PWD/Installers/$id"
   temp=$(mktemp -d "$PWD/Installers/.download.XXXXXX")
   gh release download "$id" -R "$repo" -D "$temp"
   (cd "$temp" && shasum -a 256 -c SHA256SUMS.txt >/dev/null)
   mv "$temp" "$dest"
 fi
 (cd "$dest" && shasum -a 256 -c SHA256SUMS.txt >/dev/null)
 open "$dest"
 echo "Opened the latest release in Finder."
 ;;
 *) fail "Unknown command." ;;
esac
