#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
app="Mexpol Builder.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources"
swiftc -parse-as-library launcher/Builder.swift -o "$app/MacOS/Builder"
cp packaging/icon.icns "$app/Resources/Builder.icns"
cat >"$app/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Builder</string>
<key>CFBundleIdentifier</key><string>ai.mexpol.builder</string>
<key>CFBundleName</key><string>Mexpol Builder</string>
<key>CFBundleIconFile</key><string>Builder</string>
<key>CFBundlePackageType</key><string>APPL</string>
</dict></plist>
PLIST
codesign --force --sign - "Mexpol Builder.app"
