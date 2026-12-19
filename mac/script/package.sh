#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
sourceDir="$PWD/../extension"
app="Extension Groups Helper.app"
codesign --verify --strict "dist/$app"
stage="$(mktemp -d "$PWD/dist/package.XXXXXX")/Extension Groups for Mac"
mkdir -p "$stage/extension-groups/icons"
cp "$sourceDir"/{manifest.json,popup.html,popup.js,popup.css,launcher.js,groups.mjs,descriptions.mjs,family.css} "$stage/extension-groups/"
cp "$sourceDir"/icons/icon*.png "$stage/extension-groups/icons/"
cp -R "$sourceDir/fonts" "$stage/extension-groups/"
ditto "dist/$app" "$stage/$app"
cp script/Connect.command "$stage/"
ditto -c -k --norsrc --keepParent "$stage" "$PWD/../extension-groups-mac-1.2.0.zip"
