#!/usr/bin/env bash
# Build the Android app: dist/NoteFlowStudio.apk
# Needs JDK 17+, Gradle 8.13+ and the Android SDK (ANDROID_HOME). Without NOTEFLOW_KEYSTORE the APK gets the
# debug key of this computer and cannot be installed over a version signed with the real key.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
[ -n "${NOTEFLOW_KEYSTORE:-}" ] || echo "NOTEFLOW_KEYSTORE is not set: signing with the debug key"
( cd "$ROOT/android" && gradle --console=plain -q :app:assembleRelease )
mkdir -p "$ROOT/dist" && cp "$ROOT/android/app/build/outputs/apk/release/app-release.apk" "$ROOT/dist/NoteFlowStudio.apk"
echo "Built $ROOT/dist/NoteFlowStudio.apk"
