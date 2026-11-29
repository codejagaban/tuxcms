#!/usr/bin/env bash
#
# Publishes the current commit as a TuxCMS release on GitHub, which every site
# can then update to from the control panel (see App\Services\Fleet\Updater).
#
# The release is tagged release-<commit> and carries tuxcms-<commit>.zip (the
# upload-ready app from bin/build-release.sh, vendor included, no .env) and a
# .sha256 beside it that sites check before unpacking, plus the same two files
# as tuxcms.zip for the fixed "latest" download address. It is marked the latest
# release, which is what sites update to.
#
# Usage: bin/publish-release.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo "ERROR: commit your changes first; a release is built from a commit." >&2
    exit 1
fi

git fetch -q origin
if ! git merge-base --is-ancestor HEAD origin/main; then
    echo "ERROR: push this commit to origin/main first; a release must be on main." >&2
    exit 1
fi

SHA="$(git rev-parse --short HEAD)"
TAG="release-$SHA"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT

bin/build-release.sh "$OUT/tuxcms"
(cd "$OUT" && zip -qr "tuxcms-$SHA.zip" tuxcms && shasum -a 256 "tuxcms-$SHA.zip" | awk '{print $1}' > "tuxcms-$SHA.zip.sha256")
# The same files under fixed names, so the newest release is always at
# https://github.com/<repo>/releases/latest/download/tuxcms.zip for new installs.
cp "$OUT/tuxcms-$SHA.zip" "$OUT/tuxcms.zip"
cp "$OUT/tuxcms-$SHA.zip.sha256" "$OUT/tuxcms.zip.sha256"

gh release create "$TAG" "$OUT/tuxcms-$SHA.zip" "$OUT/tuxcms-$SHA.zip.sha256" "$OUT/tuxcms.zip" "$OUT/tuxcms.zip.sha256" \
    --target "$(git rev-parse HEAD)" \
    --title "TuxCMS $SHA" \
    --notes "Built from $(git rev-parse HEAD). Sites update to the latest release from the control panel's Deployments screen, or with php artisan tuxcms:update." \
    --latest

echo "Published $TAG"
