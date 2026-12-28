# Third-party parts

The full licence texts ship with the app as `app/licenses.txt` (Settings → "Giấy phép thư viện").

| Part | Version | Licence | Where | Note |
|---|---|---|---|---|
| Verovio | 6.4.1 | LGPL-3.0 | Windows, Android, web | `app/vendor/verovio-toolkit-wasm.js`, unchanged, a separate file that can be replaced |
| Verovio, converted copy | 6.4.1 | LGPL-3.0 | Android, web | `app/vendor/compat/`, made from the file above by `scripts/verovio-compat.mjs`; the script is the record of the change |
| jsPDF | 4.2.1 | MIT | all | PDF export |
| svg2pdf.js | | MIT | all | PDF export |
| fflate | | MIT | all | ZIP, MXL, project file |
| PDF.js | 5.7.284 | Apache-2.0 | Windows, web | PDF pages. The Android app uses PdfRenderer and does not contain it. Two fallbacks were removed: evaluating code, and decoders without WebAssembly |
| OpenJPEG, JBIG2 of PDFium, QCMS | with PDF.js | BSD-2, BSD-3, MIT | Windows, web | Decoders used by PDF.js |
| Foxit fonts, Liberation Sans | with PDF.js | BSD-3, OFL-1.1 | Windows, web | Fonts for PDFs without their own |
| Liberation Serif | | OFL-1.1 | all | Text on the score |
| Smart Scan of T17SketchStudio | | MIT | all | `app/scan/scan-core.js`, adapted for sheet music |
| Neutralinojs | 6.11.0 | MIT | Windows | Window around the app |

## Optional reader
`sheet-music-scanner-1.0.t17model`: int8 copy of the reader of [Sheet Music Scanner](https://github.com/gregology/sheet-music-scanner-model) 1.0, Copyright (c) 2026 Greg Clarke, MIT. Not part of the app or of the repository. The author states that it was trained on synthetic pages, in part made from PDMX and OpenScore Lieder scores.

## Used only to build or test
esbuild (MIT), Binaryen (Apache-2.0), PyTorch (BSD-3), Playwright (Apache-2.0), MuseScore 3 (GPL) and LilyPond (GPL) to draw test pages.
Test photos and scans: "Sheet Music Scanner test set" by Greg Clarke, [CC BY 4.0](https://huggingface.co/datasets/gregology/sheet-music-scanner-eval). They are not in this repository and were not used for training the built-in reader.

## Looked at, not used
Audiveris (AGPL-3.0). See MUSIC_OMR_ARCHITECTURE.md.
