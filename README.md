# T17 NoteFlow Studio

Type music as text and get a professionally engraved score on A4 pages, then export PDF, SVG, PNG, MusicXML or MIDI. Or scan printed music: take a photo, check the notes, play along. Runs in the browser, as a single portable `.exe` on Windows 11 and as an Android app, all offline.

```
Title=Bài 1 — D major cơ bản
Composer=T17
Tempo=80
Key=D major
Time=4/4

| 0.5D4 E4 F4 G4 |
| A4 B4 C5 D5 | //
| 2Rq 2Rh |
| 0.5E4-0.5F4-0.5G4-0.5A4 B4 C5 D5 |
```

## Download

Windows: [`release/T17NoteFlowStudio.exe`](release/T17NoteFlowStudio.exe). Double-click to run, nothing to install. It is unsigned, so Windows SmartScreen asks first: *More info → Run anyway*. Settings are kept in a `.storage` folder next to the exe.

Android phone or tablet: open [`release/T17NoteFlowStudio-AltoSax.apk`](release/T17NoteFlowStudio-AltoSax.apk) on the device and allow the browser or file manager to install it. Android 8 or later. [Hướng dẫn cài](docs/HUONG_DAN_CAI_APK.md)

## Scan to Score

[Hướng dẫn scan bản nhạc](docs/HUONG_DAN_SCAN.md) · [How it works](docs/MUSIC_OMR_ARCHITECTURE.md) · [Measured accuracy](docs/OMR_BENCHMARK.md) · [Alto sax preset](docs/ALTO_SAX_PRESET.md) · [Android](docs/ANDROID_COMPATIBILITY.md) · [Progress](docs/DEVELOPMENT_PROGRESS.md)

## Syntax

| Write | Means |
|---|---|
| `Title=` `Subtitle=` `Composer=` `Lyricist=` | Page header |
| `Key=D major`, `Key=F# minor` | Key signature |
| `Time=4/4`, `6/8`, `C`, `C\|` | Time signature |
| `Tempo=80` | Quarter = 80, printed and used for playback |
| `Clef=bass` | Bass clef (treble by default) |
| `D4` | Quarter note D, octave 4 |
| `0.5D4`, `0.25D4`, `2D4`, `4D4` | Duration in beats (quarter = 1); `1.5` and `3` are dotted |
| `F#4`, `Bb4`, `Cn5`, `F##4` | Accidentals; they last to the end of the bar |
| `2E4~ 2E4` | Tie between two notes of the same pitch |
| `(b4 c4 d4)` | Slur over several notes: `(` stuck to the first note, `)` to the last. Can cross barlines and nest |
| `Instrument=alto sax` / `Pitch=concert` | Alto sax mode: typed notes are written pitch, sound is a major sixth lower; `Pitch=concert` converts concert pitch to written |
| `B4.` `B4>` `B4^` `B4=` `B4fer` `B4tr` `B4/` `B4\` `B4^/` `B4gl C5` | staccato, accent, marcato, tenuto, fermata, trill, scoop, fall, doit, glissando |
| `{A4}B4` | Grace note(s) before a note |
| `'` | Breath mark after a note |
| `@pp @p @mp @mf @f @ff` `@cresc( @)` `@dim( @)` `@text "growl"` `@rit` `@atempo` | Dynamics, hairpins, text |
| `\|: ... :\|` `:\|x3` `[1 ... [2` | Repeats and first/second endings |
| `@segno @coda @fine @tocoda @dc @ds` (`-fine`, `-coda`) | Jumps; playback follows them |
| `R*4` `%` | N bars of rest; copy previous bar |
| `R`, `Rw`, `Rh`, `Rq`, `Re`, `Rs`, `2R` | Rests (a number in front is the length in beats) |
| `\|`, `\|\|` | Barline, double barline |
| `0.5E4-0.5F4` | Beam these notes together (otherwise eighths are beamed by beat) |
| `b4_c4_d4`, `0.5G4_0.5A4_0.5B4` | Tuplet: notes joined by `_` get a bracket and a number (3 notes in the time of 2). Groups of 2 to 9 notes, rests allowed |
| `//` | Start a new line after this bar |
| `# …` | Comment line |

A first bar that is short is engraved as a pickup; a bar that is too long is split across the barline with ties, with a warning.

## How it works

`app/core.js` parses the text, applies the theory rules (bar lengths, pickup, ties, accidentals per bar, beaming by beat) and writes MusicXML. [Verovio](https://www.verovio.org) engraves it to SVG with SMuFL fonts. PDF export uses jsPDF + svg2pdf with Liberation Serif embedded so Vietnamese text prints correctly.

Labels under notes (toolbar "Ghi dưới nốt"): the typed token (`0.5D4`), the letter name (`F#4`), Vietnamese solfège (`Fa#`) or solfège with octave (`Fa#4`), in any combination. They are engraved as lyric lines, so they print and export with the score.

Text sizes (toolbar): "Cỡ chữ dưới nốt" sets the size of those labels (60-230%), "Cỡ chữ tên bài" the size of the song title (6-60 pt).

Editor: drag the edge of the left panel to resize it, pick its font and size above the text, and undo or redo the last 100 edits (Ctrl+Z / Ctrl+Y). Ctrl + mouse wheel zooms the score only. "Nghỉ giữa mỗi lần lặp" adds a rest of up to 60 seconds before each repeat, with a countdown.

Line breaks: automatic, by `//` (click a bar in the score to toggle one), a fixed number of bars per line, or a number of notes per line (always broken at a barline).

## Run and build

- Web: serve the `app/` folder with any static server (for example `npx serve app`) and open it.
- Tests: `npm test`. Web copy for old browsers: `npm run web`.
- Windows exe: `./scripts/build-exe.sh` (Linux or macOS, needs Node and curl) writes `dist/T17NoteFlowStudio.exe`, built with [Neutralinojs](https://neutralino.js.org) using the WebView2 that ships with Windows 11. Pushing a tag like `v1.0.0` builds it on GitHub Actions and attaches it to the release.

- Android: `./scripts/build-apk.sh` (Node, JDK 17+, Gradle 8.13+, Android SDK 36 in `ANDROID_HOME`, `npm ci` once) writes `dist/T17NoteFlowStudio-AltoSax.apk`. `android/` is a small WebView shell around `app/`; `app/mobile.js` and `app/mobile.css` lay the same controls out for touch. Try the touch layout in a browser with `?mobile`. Updates must be signed with the same key as the installed version: set `NOTEFLOW_KEYSTORE` and `NOTEFLOW_KEYSTORE_PASSWORD`. The key is private and must never be committed.

## Third-party

See [docs/THIRD_PARTY_LICENSES.md](docs/THIRD_PARTY_LICENSES.md).
