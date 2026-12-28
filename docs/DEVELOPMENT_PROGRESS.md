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

## Known limits
- One line of music in treble clef. Chords keep the top note.
- Photos: sharpness and flat paper matter most. See the numbers per kind of photo.
- The optional reader needs a web engine from 2021 or later and takes longer.
- The exe is not signed, so SmartScreen asks at the first start.
