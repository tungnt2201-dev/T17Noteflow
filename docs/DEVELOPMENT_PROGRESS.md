# Progress of Scan to Score

"Done" means: it works and a test or a run is named. What was not tried is said so.

## P0 Core
| Item | State | Checked by |
|---|---|---|
| Score Model, exact ticks, status of each note | done | `tests/score.test.cjs`, `review.test.cjs` |
| Old songs give the same score | done | `tests/golden` |
| MusicXML / MXL import, no DTD, ZIP limits | done | `score.test.cjs` |
| Source pitch modes | done | `score.test.cjs` |
| Smart Scan for sheet music, four corners | done | photo benchmark |
| Staves on tilted, bent, dim pages | done | benchmark, `omr.test.cjs` |
| Classic OMR for the P0 symbols | done | benchmark, `omr.test.cjs` |

## P1 More symbols
Ties, slurs, staccato, accent, tenuto, marcato, fermata, trill, breath, dynamics, repeats, endings, tuplets, grace notes, bars of rest: read and written to the text.
Tempo marks, hairpins and jumps (Segno, Coda, D.C.) are **not** read from the picture; they can be typed.
Only notes, rests, bars, key and metre are measured in the benchmark. The other marks were looked at on test pages, not counted.

## P2 Accuracy
| Item | State |
|---|---|
| Benchmark with held-out photos and scans | done, `OMR_BENCHMARK.md` |
| Optional reader from a local file with checksum | done; install, wrong file, removal and reading tried in Chromium |
| Audiveris | surveyed, not built in, not run |

## P3 Windows and Android screens
Library, Editor, Scan, Review, Practice, Settings on desktop, phone (portrait and landscape) and tablet sizes: tried in Chromium with Playwright, Vietnamese and English.

## P4 Practice
Count-in, metronome, speed, loop, large score, fingering, options per song: tried in Chromium. Sound was not listened to on a real device.

## P5 Packages
| Item | State |
|---|---|
| `T17NoteFlowStudio.exe` | built here. The same app was run as the Linux build of the same runtime: install the reader, scan, save, restart, reopen. **Not run on a real Windows computer** |
| `T17NoteFlowStudio-AltoSax.apk` | built and signed here. On an Android 10 emulator: update over 1.8.0, start, pick a picture and a PDF with the system picker, read a page, receive a photo from a stand-in camera app. **Not run on a real phone** |
| Old WebViews | Chromium 66, 74 and 83, desktop builds |
| Real camera, share, print on Android | not tried; no real device here |
| Local build scripts | `scripts/build-apk.sh`, `scripts/build-exe.sh`, `scripts/build-web.mjs` |

## 2.1.0, after the first use on a real phone
Tung ran 2.0.0 on a phone and reported stalls while playing, an unwanted note keypad and hard to see controls.
| Item | State |
|---|---|
| Playback stalls | reproduced with a 29-bar song in Chromium slowed down 6 times: Play blocked 1308 ms and 32 long tasks in 12 s before, 8 ms and 3 after. **Not yet confirmed on the phone** |
| Playback goes on after the sound device stops | tried in Chromium by suspending and by killing the audio context |
| Plain text keyboard, row of characters | tried in Chromium at keyboard-open sizes |
| The signed APK | on an Android 10 emulator: update over 2.0.0, type on the system keyboard, insert a character from the row, play. Chromium 66, 74 and 83: draw, type, play |
| Clearer controls | looked at in light and dark, portrait and landscape |

## 2.1.1, Save button in the Android editor
| Item | State |
|---|---|
| "Lưu" in the top bar of Soạn, "Lưu thành…" in the ⋮ menu | tried in Chromium with the files of the APK, 4 screen sizes: save, save again, reopen. **Not run on an emulator or a real phone** |

## Known limits
- One line of music in treble clef. Chords keep the top note.
- Photos: sharpness and flat paper matter most. See the numbers per kind of photo.
- The optional reader needs a web engine from 2021 or later and takes longer.
- The exe is not signed, so SmartScreen asks at the first start.

## 2.2.0, practice screen
Tung found the practice screen hard to understand, asked for the saxophone to stand upright, smaller notes and another metronome sound.
| Item | State |
|---|---|
| Named buttons, repeat by tapping two bars, options, guide, upright saxophone, next note at rests | done, tried in Chromium with Playwright on the Android build at 320 to 1366 pixels wide, portrait and landscape, light and dark |
| Three metronome sounds | done, play without errors; **not judged by ear** |

## 2.3.0, realistic saxophone
| Item | State |
|---|---|
| 3D model of our own (`scripts/sax`), rendered to `app/ui/sax.webp` and `sax-keys.webp` | done; the renderer measures the visible part of every key: 96.8 to 100 % |
| Bar background after stopping, ⋮ menu in review | fixed, tried in Chromium with Playwright on the Android build |
