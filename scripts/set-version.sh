#!/usr/bin/env bash
# Usage: scripts/set-version.sh 1.4.1   (updates every place that shows or checks the version)
set -euo pipefail
V="$1"; D="$(date +%d/%m/%Y)"
cd "$(dirname "$0")/.."
echo "$V" > VERSION
sed -i -E "s/const VERSION = \"[0-9.]+\"/const VERSION = \"$V\"/" app/core.js
sed -i -E "s/const APP_VERSION = \"[0-9.]+\"/const APP_VERSION = \"$V\"/" app/app.js
sed -i -E "s|(name=\"nf-version\" content=\")[0-9.]+|\1$V|; s|(id=\"ver\"[^>]*>)v[0-9.]+ · [0-9/]+|\1v$V · $D|; s#(core|app|mobile)\.(js|css)\?v=[0-9.]+#\1.\2?v=$V#g" app/index.html
sed -i -E "s/\"version\": \"[0-9.]+\"/\"version\": \"$V\"/" desktop/neutralino.config.json
echo "Version set to $V ($D)"
