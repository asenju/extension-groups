#!/bin/bash
# Check the helper's decisions on plain data. Does not open Chrome or need Accessibility.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist
swiftc -module-cache-path "$PWD/dist/ModuleCache" Sources/{ExtensionID,MenuRow}.swift Tests/main.swift -o dist/tests
./dist/tests
