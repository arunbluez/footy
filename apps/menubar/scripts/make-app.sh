#!/usr/bin/env bash
# Assemble a distributable FootyMenuBar.app from a release build.
# Run on macOS from apps/menubar:  ./scripts/make-app.sh
set -euo pipefail

cd "$(dirname "$0")/.."

APP="FootyMenuBar.app"
BIN_NAME="FootyMenuBar"

echo "› building release binary…"
swift build -c release

BIN_PATH="$(swift build -c release --show-bin-path)/$BIN_NAME"

echo "› assembling $APP…"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN_PATH" "$APP/Contents/MacOS/$BIN_NAME"
cp Resources/Info.plist "$APP/Contents/Info.plist"

echo "✓ built $APP"
echo
echo "Next (for distribution outside your own Mac):"
echo "  codesign --deep --force --options runtime \\"
echo "    --sign \"Developer ID Application: YOUR NAME (TEAMID)\" $APP"
echo "  # then notarize:"
echo "  ditto -c -k --keepParent $APP FootyMenuBar.zip"
echo "  xcrun notarytool submit FootyMenuBar.zip --keychain-profile NOTARY --wait"
echo "  xcrun stapler staple $APP"
echo
echo "To just try it now:  open $APP   (or: swift run)"
