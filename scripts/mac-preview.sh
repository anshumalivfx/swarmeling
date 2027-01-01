#!/bin/bash
# Apple Silicon development previews only. Distribution signing requires Developer ID.
set -euo pipefail
test "$(uname -m)" = arm64
test "$(uname -s)" = Darwin
version=$(node -p "require('./package.json').version")
name="Swarmeling-$version-arm64"
tmp=$(mktemp -d)
stage="$tmp/image"
app="$stage/Swarmeling.app"
mkdir -p "$stage" out
npm run build
CSC_IDENTITY_AUTO_DISCOVERY=false ./node_modules/.bin/electron-builder --mac dir --arm64 --publish never
ditto out/mac-arm64/Swarmeling.app "$app"
# Seal Mach-O binaries and nested bundles from the inside out after Electron renaming.
find "$app/Contents/Frameworks" -depth \( -type f -o -name '*.app' -o -name '*.framework' -o -name '*.xpc' \) -print0 |
while IFS= read -r -d '' part; do
  if [[ -d "$part" ]] || file -b "$part" | grep -q 'Mach-O'; then
    codesign --force --sign - --timestamp=none "$part"
  fi
done
codesign --force --sign - --timestamp=none "$app"
codesign --verify --deep --strict --verbose=2 "$app"
ln -s /Applications "$stage/Applications"
image="$PWD/out/$name.dmg"
hdiutil create -srcfolder "$stage" -volname "$name" -fs HFS+ -format UDZO "$image"
hdiutil verify "$image"
hdiutil attach -readonly -nobrowse -mountpoint "$tmp/mount" "$image"
trap 'hdiutil detach "$tmp/mount"' EXIT
installed="$tmp/Swarmeling.app"
ditto "$tmp/mount/Swarmeling.app" "$installed"
codesign --verify --deep --strict --verbose=2 "$installed"
lipo -verify_arch arm64 "$installed/Contents/MacOS/Swarmeling"
shasum -a 256 "$image"
SWARMELING_TEST_APP="$installed/Contents/MacOS/Swarmeling" npm run e2e
