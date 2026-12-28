# Android compatibility

- Package `vn.t17.noteflow`, minSdk 26 (Android 8), targetSdk 36. Android 7, which 1.8.0 still accepted, is no longer supported.
- One APK for all processors: it holds no native code.
- **No permissions at all**, not even INTERNET or CAMERA. Photos are taken by the camera app of the device, files come and go through the system file picker.
- Only pages inside the app reach the bridge `NFAndroid`; every other address is blocked.
- If Android closes the app while the camera is open, the photo is picked up at the next start. Scans are saved after every step.

## Old WebViews
`scripts/build-web.mjs` lowers JavaScript and CSS to the level of Chrome 58, `ui/compat.js` adds missing functions. Verovio is built with WebAssembly exceptions, which need WebView 95 or later, so older ones get the converted copy in `vendor/compat`.

| Web engine | Start, score | Scan and review | Practice |
|---|---|---|---|
| Chromium 66 (2018) | works | works | works |
| Chromium 74 (2019) | works | works | works |
| Chromium 83 (2020) | works | works | works |
| Current Chromium | works | works | works |

Tested with the desktop builds of these versions, not with the WebViews of real phones. WebAssembly SIMD, needed by the optional reader, starts with version 91. The built-in reader runs without it, more slowly.

## Memory
On devices with less than about 4.5 GB, or with "Save memory" on, pages are read at 2500 pixels instead of 3400, one picture is held at a time, and the reader is released after each page. PDF pages are drawn one by one by Android's PdfRenderer.

@EMULATOR@
