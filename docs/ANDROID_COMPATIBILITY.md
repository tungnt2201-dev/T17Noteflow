# Android compatibility

- Package `vn.t17.noteflow`, minSdk 26 (Android 8), targetSdk 36. Android 7, which 1.8.0 still accepted, is no longer supported.
- One APK for all processors: it holds no native code.
- **No system permissions**, not even INTERNET or CAMERA. The only entry is the app's own `vn.t17.noteflow.NONE`, which grants nothing: Android's Camera2 app crashes when the asking app lists no permission. Photos are taken by the camera app of the device, files come and go through the system file picker.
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

## Run on an emulator
Android 10 emulator (x86_64, software emulation, WebView 74, GPU raster of the WebView turned off because the emulator's graphics driver drew broken text), 28 December 2026:

| Step | Result |
|---|---|
| Version 1.8.0 installed, then 2.0.0 over it with the same key | update accepted, first install time kept |
| 1.8.0 on this WebView | does not start (syntax errors) |
| 2.0.0 on this WebView | starts, score is drawn, all five areas reachable |
| Pick a PNG with the system picker, find corners, read, review | 62 notes shown, all as printed |
| Back button | review → list of scans, project kept |
| Pick a PDF of 3 pages | thumbnails, page choice, 3 pages added |
| Take a photo | the camera app of the emulator closed itself, first because our app listed no permission (fixed), then because the emulator has no usable camera. With a small stand-in camera app that returns a real 48 megapixel photo (6048 x 8064) the photo arrives in the scan |

The steps for the PNG, the Back button and the PDF were run with a build made shortly before the final one. The final APK (`release/T17NoteFlowStudio-AltoSax.apk`) was then installed over it, started, took the 48 megapixel photo, found the paper and read all 10 staves: 64 bars, 167 notes and rests, the same counts as on the computer.

Not checked there: sharing, printing, sound. Times on this emulator say nothing about phones.

**No real phone or tablet was available. Everything above is an emulator or a desktop build of the browser engine.**
