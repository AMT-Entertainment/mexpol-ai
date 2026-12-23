#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
repo=AMT-Entertainment/mexpol-ai
if ! command -v node >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh" --no-use
  nvm use --silent 24
fi
command -v node >/dev/null || { echo "Install Node.js 24 to build locally."; exit 1; }
[[ "$(gh repo view "$repo" --json visibility --jq .visibility)" == PRIVATE ]]
sha=$(git rev-parse HEAD)
[[ "$sha" == "$(gh api "repos/$repo/commits/main" --jq .sha)" ]] || { echo "Sync main first."; exit 1; }
prefix=$(node -p "require('./package.json').version.split('.').slice(0,2).join('.')")
patch=$(gh api --paginate "repos/$repo/releases?per_page=100" --jq '.[].tag_name' |
  awk -F. -v p="v$prefix" 'BEGIN{n=3} $1"."$2==p && $3~/^[0-9]+$/ && $3+0>n {n=$3+0} END{print n+1}')
version="$prefix.$patch"
tag=v$version
arch=$(node -p process.arch)
target="$PWD/Installers/$tag"
mkdir -p "$target"
temp=$(mktemp -d "${TMPDIR:-/tmp}/mexpol-package.XXXXXXXX")
trap 'rm -rf "$temp"' EXIT
# Package exactly the revision GitHub will build, without any unrelated working files.
git archive "$sha" | tar -xf - -C "$temp"
(
  cd "$temp"
  npm ci --no-audit --no-fund >"$target/build.log" 2>&1 || { tail -20 "$target/build.log"; exit 1; }
  npm pkg set version="$version"
  npm run build
  node packaging/mac.cjs "$arch"
)
dmg="Mexpol-AI-$version-macOS-$arch.dmg"
cp "$temp/dist/Mexpol-AI-macOS-$arch.dmg" "$target/$dmg"
sum=$(shasum -a 256 "$target/$dmg" | cut -d' ' -f1)
gh release create "$tag" "$target/$dmg" --repo "$repo" --draft --target "$sha" --title "Mexpol AI $tag" --notes "Private test build from $sha. macOS $arch DMG (ad hoc signed), Windows x64 setup with uninstaller, Linux x64 AppImage and Debian package."
gh workflow run desktop.yml -R "$repo" --ref main -f version="$version" -f sha="$sha" -f dmg_sha="$sum"
echo "Mac installer uploaded for $tag. GitHub will publish all three platforms after verification."
