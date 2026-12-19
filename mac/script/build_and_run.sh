#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mode="${1:-run}"
case "$mode" in run|--build|--install) ;; *) echo 'Use --build or --install' >&2; exit 2;; esac
app="$PWD/dist/Extension Groups Helper.app"
bin="Contents/MacOS/ExtensionGroupsHelper"
mkdir -p "$app/Contents/"{MacOS,Resources}
swiftc -O -target "$(uname -m)-apple-macosx13.0" -module-cache-path "$PWD/dist/ModuleCache" Sources/*.swift -o "$app/$bin"
cp Resources/Info.plist "$app/Contents/"
cp Resources/Helper.icns "$app/Contents/Resources/"
# Default to a local ad hoc signature. Pass a signing identity for a stable signature across builds.
identity="${CODE_SIGN_IDENTITY:--}"
codesign --force --options runtime --sign "$identity" "$app"
codesign --verify --strict "$app"
if [[ "$mode" == --install ]]; then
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
