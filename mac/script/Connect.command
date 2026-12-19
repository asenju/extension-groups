#!/bin/bash
# Reconnect a relocated copy of the Mac kit to its own unpacked extension.
set -euo pipefail
cd "$(dirname "$0")"
app="Extension Groups Helper.app"
exe="Contents/MacOS/ExtensionGroupsHelper"
dest="/Applications/$app"
[[ -e "extension-groups/manifest.json" ]] || { echo 'Keep the app and extension-groups folder together.'; exit 1; }
codesign --verify --strict "$app"
if [[ ! -e "$dest" ]]; then
  ditto "$app" "$dest"
elif ! cmp -s "$app/$exe" "$dest/$exe"; then
  echo "A different version is installed. The installed app and its connection were left alone."
  exit 1
fi
codesign --verify --strict "$dest"
"$dest/$exe" --register "$PWD/extension-groups"
echo 'In chrome://extensions, turn on Developer mode, click Load unpacked and select this folder:'
echo "$PWD/extension-groups"
open "$dest"
