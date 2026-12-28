#!/usr/bin/env bash
# Build the portable Windows app: dist/T17NoteFlowStudio.exe
set -euo pipefail
NL_VERSION=6.11.0
NEU_VERSION=11.8.0
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
B="$ROOT/build"
rm -rf "$B" && mkdir -p "$B/bin" "$B/resources/js"
cp -r "$ROOT/app/." "$B/resources/"
rm -rf "$B/resources/vendor/compat" # only for Android WebViews from before 2021
cp "$ROOT/desktop/neutralino.config.json" "$B/"
# Neutralino runtime + client library
curl -sSL -o "$B/nl.zip" "https://github.com/neutralinojs/neutralinojs/releases/download/v$NL_VERSION/neutralinojs-v$NL_VERSION.zip"
unzip -q -o "$B/nl.zip" neutralino-win_x64.exe neutralino-linux_x64 -d "$B/bin" && rm "$B/nl.zip"
chmod +x "$B/bin/"*
( cd "$B" && npm pack --silent "@neutralinojs/lib@$NL_VERSION" >/dev/null && tar -xzf neutralinojs-lib-*.tgz && cp package/dist/neutralino.js resources/js/ && rm -rf package neutralinojs-lib-*.tgz )
# load the client library before the app scripts
sed -i 's#<script src="core.js#<script src="js/neutralino.js"></script>\n<script src="core.js#' "$B/resources/index.html"
( cd "$B" && npx --yes "@neutralinojs/neu@$NEU_VERSION" build --release --embed-resources )
mkdir -p "$ROOT/dist" && cp "$B/dist/NoteFlowStudio/NoteFlowStudio-win_x64.exe" "$ROOT/dist/T17NoteFlowStudio.exe"
echo "Built $ROOT/dist/T17NoteFlowStudio.exe"
