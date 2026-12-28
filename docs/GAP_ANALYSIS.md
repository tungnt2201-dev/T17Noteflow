# Gap analysis: 1.8.0 against the Scan to Score specification (V2.0)

What the app had before this work, what was missing, and how it was closed.

| Area | In 1.8.0 | Missing | Now |
|---|---|---|---|
| Notation core | Text parser, bar fitting, MusicXML writer, Verovio engraving, playback, PDF/SVG/PNG/MIDI export | A model for notes with doubt, place on a picture and history | `app/score/score-model.js`; the text syntax is unchanged and old songs give the same score (`tests/golden`) |
| MusicXML | Export only | Import, `.mxl`, protection against hostile files | `musicxml-importer.js` |
| Pitch | `Pitch=concert` in text | A question before conversion, no double transposition | Three source pitch modes, tested against each other |
| Page pictures | None | Camera, pictures, PDF, multi-page, corners, crop, cleaning | Smart Scan of T17SketchStudio as `app/scan/scan-core.js`, new "sheet" settings, page screen |
| Reading notes | None | Everything | `app/omr/` (see MUSIC_OMR_ARCHITECTURE.md) |
| Correcting | Text editor | Picture, symbols and score side by side | `app/ui/review.js` |
| Practice | Play range, repeat, speed | Count-in, metronome, fingering, one-song memory, large view | `app/ui/practice.js`, `fingering.js` |
| Library | Song list | Scans in progress, project file | Library area, `.t17score` |
| Android | WebView shell, share, save, print | Camera, picture and PDF picking, old WebViews, memory | See ANDROID_COMPATIBILITY.md |
| Tests | None in the repository | Unit and engine tests, benchmark | `tests/`, `scripts/omr/bench/` |

Not rewritten: `core.js`, the editor, engraving, playback and export stay as they were, apart from small hooks.
