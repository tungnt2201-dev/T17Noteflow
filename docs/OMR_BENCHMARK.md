# How well the music reader reads

Measured on 28 December 2026 with version 2.0.0, by `scripts/omr/bench/run.cjs`. All numbers are percentages and come from the files that run wrote; nothing is estimated.

- **built-in**: T17 Classic OMR 1.0.0, in every app.
- **optional**: the same with Sheet Music Scanner 1.0 (`.t17model`, installed from a file) reading notes and lengths.
- *Notes found*: printed notes that were read (recall). *Precision*: read notes that are really printed. Pitch, octave, accidental and length are counted over the notes found, accidental over those with the right pitch.
- *Bars fully right*: every note and rest of the bar has the right pitch, octave, accidental and length. One mistake makes the bar wrong.
- **In scope**: one line of music in treble clef, without chords or several voices, which is what the app is made for. **Other** has chords, voices or tremolo; the app keeps the top note only, so it cannot get all of these right.

## Pictures never used while building the reader
These sets were read once, after the last change to the reader. Nothing was tuned on them. They come from the public test set of Sheet Music Scanner: the model was not trained on them, but they are its author's own test set, so for the optional reader they are not fully independent.

### Phone photos, in scope
| Kind | Sheets | Reader | Notes found | Precision | Pitch name | with octave | Accidental | Length | Rests | Bars fully right |
|---|---|---|---|---|---|---|---|---|---|---|
| Seen at a steep angle | 7 | built-in | 88.2 | 99.1 | 99.1 | 98.9 | 97.2 | 94.1 | 87.8 | **54.2** (154/284) |
|  | 7 | optional | 99.6 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | **99.3** (282/284) |
| Shadow over the page | 4 | built-in | 100.0 | 99.8 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | **99.4** (170/171) |
|  | 4 | optional | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | **100.0** (171/171) |
| Flat page | 8 | built-in | 100.0 | 100.0 | 100.0 | 100.0 | 99.6 | 100.0 | 100.0 | **99.0** (304/307) |
|  | 8 | optional | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | **100.0** (307/307) |
| Bent page | 9 | built-in | 99.5 | 100.0 | 99.9 | 99.9 | 97.1 | 100.0 | 97.9 | **87.6** (297/339) |
|  | 9 | optional | 99.9 | 100.0 | 99.9 | 99.9 | 100.0 | 99.9 | 100.0 | **98.8** (335/339) |
| Bent page with shadow | 2 | built-in | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 95.2 | **98.2** (54/55) |
|  | 2 | optional | 100.0 | 99.7 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | **100.0** (55/55) |
| On a music stand | 2 | built-in | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | **100.0** (55/55) |
|  | 2 | optional | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | **100.0** (55/55) |
| **All** | 32 | built-in | 97.2 | 99.8 | 99.8 | 99.8 | 98.5 | 98.8 | 96.4 | **85.4** (1034/1211) |
|  | 32 | optional | 99.9 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | **99.5** (1205/1211) |

### Scans of real prints, in scope
| Kind | Sheets | Reader | Notes found | Precision | Pitch name | with octave | Accidental | Length | Rests | Bars fully right |
|---|---|---|---|---|---|---|---|---|---|---|
| Scan | 5 | built-in | 100.0 | 98.8 | 100.0 | 100.0 | 100.0 | 99.2 | 100.0 | **98.6** (143/145) |
|  | 5 | optional | 100.0 | 98.0 | 100.0 | 100.0 | 100.0 | 99.5 | 100.0 | **98.6** (143/145) |

### Scans of real prints, other
| Kind | Sheets | Reader | Notes found | Precision | Pitch name | with octave | Accidental | Length | Rests | Bars fully right |
|---|---|---|---|---|---|---|---|---|---|---|
| Scan | 11 | built-in | 99.9 | 99.7 | 95.4 | 94.6 | 99.9 | 88.2 | 99.2 | **80.0** (364/455) |
|  | 11 | optional | 99.9 | 100.0 | 95.4 | 94.9 | 100.0 | 90.9 | 100.0 | **83.1** (378/455) |


## Pictures used while building the reader
Better numbers are expected here, because mistakes on these were looked at and repaired.

### Phone photos, in scope
| Kind | Sheets | Reader | Notes found | Precision | Pitch name | with octave | Accidental | Length | Rests | Bars fully right |
|---|---|---|---|---|---|---|---|---|---|---|
| Seen at a steep angle | 3 | built-in | 99.6 | 100.0 | 99.4 | 99.4 | 100.0 | 100.0 | 100.0 | **97.1** (136/140) |
|  | 3 | optional | 99.7 | 100.0 | 100.0 | 100.0 | 100.0 | 99.9 | 100.0 | **99.3** (139/140) |
| Shadow over the page | 3 | built-in | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | **100.0** (140/140) |
|  | 3 | optional | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | **100.0** (140/140) |
| Flat page | 3 | built-in | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | **99.3** (139/140) |
|  | 3 | optional | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | **100.0** (140/140) |
| Bent page | 3 | built-in | 99.6 | 100.0 | 99.9 | 99.9 | 74.7 | 99.7 | 91.3 | **74.3** (104/140) |
|  | 3 | optional | 99.9 | 100.0 | 100.0 | 100.0 | 100.0 | 99.6 | 100.0 | **98.6** (138/140) |
| **All** | 12 | built-in | 99.8 | 100.0 | 99.8 | 99.8 | 93.7 | 99.9 | 97.8 | **92.7** (519/560) |
|  | 12 | optional | 99.9 | 100.0 | 100.0 | 100.0 | 100.0 | 99.9 | 100.0 | **99.5** (557/560) |

### Phone photos, other
| Kind | Sheets | Reader | Notes found | Precision | Pitch name | with octave | Accidental | Length | Rests | Bars fully right |
|---|---|---|---|---|---|---|---|---|---|---|
| Seen at a steep angle | 2 | built-in | 100.0 | 97.1 | 98.9 | 98.9 | 93.3 | 91.9 | 97.4 | **55.9** (33/59) |
|  | 2 | optional | 100.0 | 100.0 | 98.9 | 98.9 | 100.0 | 100.0 | 100.0 | **96.6** (57/59) |
| Bent page | 4 | built-in | 100.0 | 99.3 | 99.2 | 99.2 | 100.0 | 99.2 | 98.7 | **94.4** (118/125) |
|  | 4 | optional | 100.0 | 100.0 | 99.2 | 99.2 | 100.0 | 99.8 | 100.0 | **96.0** (120/125) |
| Flat page | 4 | built-in | 100.0 | 99.6 | 98.9 | 98.9 | 100.0 | 98.7 | 100.0 | **94.1** (111/118) |
|  | 4 | optional | 100.0 | 100.0 | 98.9 | 98.9 | 100.0 | 100.0 | 100.0 | **96.6** (114/118) |
| On a music stand | 2 | built-in | 99.6 | 99.6 | 98.9 | 98.9 | 100.0 | 98.9 | 100.0 | **94.9** (56/59) |
|  | 2 | optional | 100.0 | 100.0 | 98.9 | 98.9 | 100.0 | 100.0 | 100.0 | **96.6** (57/59) |
| Bent page with shadow | 2 | built-in | 100.0 | 100.0 | 98.9 | 98.9 | 100.0 | 99.3 | 97.4 | **93.2** (55/59) |
|  | 2 | optional | 100.0 | 100.0 | 98.9 | 98.9 | 100.0 | 99.6 | 100.0 | **94.9** (56/59) |
| Shadow over the page | 2 | built-in | 100.0 | 99.6 | 98.9 | 98.9 | 100.0 | 99.3 | 100.0 | **94.9** (56/59) |
|  | 2 | optional | 100.0 | 100.0 | 98.9 | 98.9 | 100.0 | 100.0 | 100.0 | **96.6** (57/59) |
| **All** | 16 | built-in | 100.0 | 99.3 | 99.0 | 99.0 | 99.2 | 98.2 | 99.0 | **89.6** (429/479) |
|  | 16 | optional | 100.0 | 100.0 | 99.0 | 99.0 | 100.0 | 99.9 | 100.0 | **96.2** (461/479) |

### Scans, in scope
| Kind | Sheets | Reader | Notes found | Precision | Pitch name | with octave | Accidental | Length | Rests | Bars fully right |
|---|---|---|---|---|---|---|---|---|---|---|
| Scan | 9 | built-in | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 98.9 | 100.0 | **98.8** (245/248) |
|  | 9 | optional | 99.9 | 100.0 | 100.0 | 100.0 | 100.0 | 99.5 | 100.0 | **99.2** (246/248) |

### Synthetic pictures, 12 songs in 7 conditions
Engraved with Verovio, MuseScore and LilyPond, then disturbed by `scripts/omr/bench/distort.py`. They are simulations, not photos.

| Kind | Sheets | Reader | Notes found | Precision | Pitch name | with octave | Accidental | Length | Rests | Bars fully right |
|---|---|---|---|---|---|---|---|---|---|---|
| Clean picture | 12 | built-in | 99.9 | 100.0 | 100.0 | 100.0 | 100.0 | 98.8 | 100.0 | **97.6** (245/251) |
|  | 12 | optional | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 99.8 | 100.0 | **99.6** (250/251) |
| Shadow over the page | 12 | built-in | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 98.8 | 100.0 | **98.0** (246/251) |
|  | 12 | optional | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 99.8 | 100.0 | **99.6** (250/251) |
| Slightly curved | 12 | built-in | 99.9 | 100.0 | 100.0 | 100.0 | 100.0 | 99.7 | 100.0 | **99.2** (249/251) |
|  | 12 | optional | 100.0 | 100.0 | 100.0 | 100.0 | 100.0 | 99.8 | 100.0 | **99.6** (250/251) |
| Dim | 12 | built-in | 99.9 | 100.0 | 100.0 | 100.0 | 99.8 | 98.8 | 100.0 | **97.2** (244/251) |
|  | 12 | optional | 99.9 | 100.0 | 100.0 | 100.0 | 99.8 | 99.8 | 100.0 | **99.2** (249/251) |
| Low quality (blur, noise, strong JPEG) | 12 | built-in | 98.9 | 100.0 | 100.0 | 100.0 | 100.0 | 99.4 | 100.0 | **96.8** (243/251) |
|  | 12 | optional | 99.0 | 100.0 | 100.0 | 100.0 | 99.8 | 100.0 | 100.0 | **98.0** (246/251) |
| Tilted | 12 | built-in | 99.9 | 100.0 | 100.0 | 100.0 | 99.8 | 99.0 | 100.0 | **98.0** (246/251) |
|  | 12 | optional | 100.0 | 100.0 | 100.0 | 100.0 | 99.8 | 99.8 | 100.0 | **99.2** (249/251) |
| Busy background | 12 | built-in | 99.9 | 100.0 | 100.0 | 100.0 | 99.9 | 99.7 | 100.0 | **98.4** (247/251) |
|  | 12 | optional | 100.0 | 100.0 | 100.0 | 100.0 | 99.8 | 99.9 | 100.0 | **99.2** (249/251) |
| **All** | 84 | built-in | 99.8 | 100.0 | 100.0 | 100.0 | 99.9 | 99.2 | 100.0 | **97.9** (1720/1757) |
|  | 84 | optional | 99.8 | 100.0 | 100.0 | 100.0 | 99.9 | 99.8 | 100.0 | **99.2** (1743/1757) |


## Time and memory
From a picture file to the finished reading, one page, in Chromium with the web files of the APK, on the cloud computer used for the build (4 cores). Memory is the largest share of the page process. **These are not phone numbers; no phone was available.**

| Picture | Reader | Mode | Open and find the page | Read | Memory while opening | Memory while reading |
|---|---|---|---|---|---|---|
| Photo 6048 x 8064, 10 staves | built-in | normal | 3.3 s | 3.8 s | 578 MB | 615 MB |
| Photo 6048 x 8064, 10 staves | built-in | save memory | 2.6 s | 3.4 s | 350 MB | 391 MB |
| Photo 6048 x 8064, 10 staves | optional | normal | 3.1 s | 11.4 s | 590 MB | 683 MB |
| Clean page, 5 staves | built-in | normal | 1.3 s | 1.8 s | 307 MB | 376 MB |
| Clean page, 5 staves | built-in | save memory | 1.3 s | 1.8 s | 276 MB | 328 MB |
| Clean page, 5 staves | optional | normal | 1.2 s | 5.9 s | 327 MB | 411 MB |

The page process takes about 170 MB before a scan starts. On a device with little memory the optional reader stays off until the person turns it on.

| File | Size |
|---|---|
| T17NoteFlowStudio-AltoSax.apk | 6,135,828 bytes |
| T17NoteFlowStudio.exe | 15,913,984 bytes |
| sheet-music-scanner-1.0.t17model | 6,491,644 bytes |

## What was tested where
| | Where |
|---|---|
| Accuracy | Node on the build computer, same code as in the apps |
| PDF of 3 pages, clean | Chromium: 46 bars read, see `DEVELOPMENT_PROGRESS.md`; no accuracy count for PDF |
| Pages without music (text, ruled paper, noise) | 0 notes invented in 4 pictures |
| Android | emulator only, see `ANDROID_COMPATIBILITY.md` |
| Real phone, real Windows computer | **not done** |

## What goes wrong
- **Steep angles** are the weak point of the built-in reader: far staves are small and blurred. The app shows the four corners; a picture from straight above is worth the second try.
- A blurred key signature makes many bars wrong at once. A close call is marked as uncertain.
- Audiveris was not measured: it is a separate Java program for computers, see `MUSIC_OMR_ARCHITECTURE.md`.

## Run it again
```
node scripts/omr/bench/run.cjs set.json --json out.json [--model file.t17model]
```
`set.json` is a list of `{ "name", "image", "truth", "photo", "group" }`. The photos are not in this repository.
