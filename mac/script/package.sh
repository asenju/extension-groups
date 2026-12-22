#!/bin/bash
# Build from a clean copy of the tracked source. Never ship a developer certificate.
set -euo pipefail
cd "$(dirname "$0")/.."
sourceDir="$PWD/../extension"
app="$(CODE_SIGN_IDENTITY=- ./script/build_and_run.sh --universal)"
stage="$(dirname "$app")"
kit="Extension Groups for Mac"
folder="$stage/$kit/extension-groups"
mkdir -p "$folder"/{icons,fonts}
cp "$sourceDir"/{manifest.json,popup.html,popup.js,popup.css,backup.html,backup.js,backup.mjs,launcher.js,groups.mjs,descriptions.mjs,family.css} "$folder/"
cp "$sourceDir"/icons/icon{16,32,48,128}.png "$folder/icons/"
cp "$sourceDir"/fonts/{OFL.txt,inter-var-latin.woff2,playfair-var-latin.woff2} "$folder/fonts/"
cp INSTALL.txt "$stage/$kit/READ ME.txt"
mv "$app" "$stage/$kit/"
app="$stage/$kit/Extension Groups Helper.app"
codesign --verify --strict --all-architectures "$app"
archs="$(xcrun lipo -archs "$app/Contents/MacOS/ExtensionGroupsHelper")"
for arch in arm64 x86_64; do
  [[ " $archs " == *" $arch "* ]] || { echo "Missing $arch" >&2; exit 1; }
done
(
  cd "$stage/$kit"
  zip -Xqr "$stage/extension-groups-chrome.zip" extension-groups
  cd "$stage"
  zip -Xqr extension-groups-mac.zip "$kit"
  shasum -a 256 extension-groups-{chrome,mac}.zip > SHA256SUMS.txt
)
mkdir -p dist/release
cp "$stage"/{extension-groups-chrome.zip,extension-groups-mac.zip,SHA256SUMS.txt} dist/release/
echo 'Downloads are in mac/dist/release'
