#!/usr/bin/env bash
# Build the Android app: dist/T17NoteFlowStudio-AltoSax.apk
# Needs Node 18+ (run npm ci once), JDK 17+, Gradle 8.13+ and the Android SDK (ANDROID_HOME). Without NOTEFLOW_KEYSTORE the APK gets the
# debug key of this computer and cannot be installed over a version signed with the real key.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
[ -n "${NOTEFLOW_KEYSTORE:-}" ] || echo "NOTEFLOW_KEYSTORE is not set: signing with the debug key"
node "$ROOT/scripts/build-web.mjs" "$ROOT/dist/web-android" --no-pdfjs # the same app, lowered for old WebViews; Android draws PDF pages itself
( cd "$ROOT/android" && gradle --console=plain -q :app:assembleRelease )
mkdir -p "$ROOT/dist" && cp "$ROOT/android/app/build/outputs/apk/release/app-release.apk" "$ROOT/dist/T17NoteFlowStudio-AltoSax.apk"
echo "Built $ROOT/dist/T17NoteFlowStudio-AltoSax.apk"
