#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mode="${1:-run}"
case "$mode" in run|--build|--install|--universal) ;; *) echo 'Use --build, --install or --universal' >&2; exit 2;; esac
output="$PWD/dist"
if [[ "$mode" == --universal ]]; then
  mkdir -p "$output"
  output="$(mktemp -d "$output/universal.XXXXXX")"
fi
app="$output/Extension Groups Helper.app"
bin="Contents/MacOS/ExtensionGroupsHelper"
mkdir -p "$app/Contents/"{MacOS,Resources}
compile() {
  swiftc -O -Xlinker -x -target "$1-apple-macosx13.0" -module-cache-path "$PWD/dist/ModuleCache" Sources/*.swift -o "$2"
}
if [[ "$mode" == --universal ]]; then
  for arch in arm64 x86_64; do
    compile "$arch" "$output/$arch"
  done
  xcrun lipo -create "$output/arm64" "$output/x86_64" -output "$app/$bin"
else
  compile "$(uname -m)" "$app/$bin"
fi
cp Resources/Info.plist "$app/Contents/"
cp Resources/Helper.icns "$app/Contents/Resources/"
# Default to a local ad hoc signature. Pass a signing identity for a stable signature across builds.
identity="${CODE_SIGN_IDENTITY:--}"
codesign --force --options runtime --sign "$identity" "$app"
codesign --verify --strict "$app"
if [[ "$mode" == --universal ]]; then
  echo "$app"
elif [[ "$mode" == --install ]]; then
  dest="/Applications/Extension Groups Helper.app"
  if [[ -e "$dest" ]] && [[ "$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$dest/Contents/Info.plist")" != "org.extensiongroups.Helper" ]]; then
    echo 'A different helper is installed at this path. No changes made.' >&2
    exit 1
  fi
  ditto "$app" "$dest"
  codesign --verify --strict "$dest"
  "$dest/$bin" --register "$PWD/../extension"
elif [[ "$mode" == run ]]; then
  open "$app"
fi
