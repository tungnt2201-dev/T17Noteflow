# How Scan to Score works

One set of files in `app/` runs on Windows and Android. Everything happens on the device.

```
picture ─ sheet.js: find the paper, four corners ─ scan-core.js: straighten
        ─ staff.js: staves, their bends, one straight strip per staff
        ─ net.js + model.js: symbols on the strip      (built-in reader)
        ─ smart.js: tokens of the strip                (optional reader)
        ─ decode.js: notes, bars, keys, metre ─ Score Model ─ review ─ NoteFlow text ─ score
```

## Files kept for each page
The picture as it came (never changed), the corners, turn and crop as settings, the straightened picture, and the raw reading. The cleaned picture is made when it is looked at.
The straightened strips and ink map are made in memory and dropped. They can always be made again from the original.

## Engine interface
`recognize(input, options, onProgress)`, `cancel()`, `getCapabilities()`, `getVersion()` in `omr/classic.js`. `readPage` and `assemble` are the two halves, so that one page can be read again without the others.

## Engine A: T17 Classic OMR (always there)
1. **Ink map**: local background removed, so shadow and dim light do not matter much.
2. **Staves**: five evenly spaced lines are searched column by column and followed along their local slope. Staves that are too faint are searched where their neighbours say they must be, and are kept only if a clef is read on them.
3. **Strip**: each staff becomes a straight picture, 10 pixels per staff space, 16 spaces high.
4. **Symbols**: a small network (134,339 weights, 170 kB) marks 50 kinds of symbols and the attributes of each note head. It was trained for this project on pages drawn by `scripts/omr/render.cjs`; no outside pictures were used. WebAssembly SIMD where present, plain JavaScript otherwise, same results.
5. **Rules** (`decode.js`): accidentals, dots, flags, chords, tuplets, ties, key course over all lines, bars.

## Engine C: optional reader
A `.t17model` file installed by the person in Settings. The one accepted file is an int8 copy (6.2 MB) of the reader of *Sheet Music Scanner* 1.0 by Greg Clarke (MIT), made by `scripts/omr/smart/pack.py`. The SHA-256 of the file must be on the list in `omr/smart.js`, and it is checked again at every load. The app never downloads it.
It gives notes, lengths, rests, bars, key and metre. Places on the picture, articulation, slurs and dynamics still come from Engine A, and notes on which the two disagree and the reader is not sure are marked. It needs WebAssembly SIMD, and stays off on devices with little memory until the person turns it on.

## Engine B: Audiveris (surveyed, not built in)
[Audiveris](https://github.com/audiveris/audiveris) is a desktop program in Java under AGPL-3.0. Its [Windows installer](https://audiveris.github.io/audiveris/_pages/tutorials/install/binaries/) is about 66 MB and brings its own Java. It writes MusicXML. It cannot run on Android and is several times larger than this app, so it is not included. Who has it can export MusicXML there and open the file here (Scan to Score, "MusicXML / MXL"), which keeps the two programs and their licences apart. It was not run for this survey.

## Rules that are never broken
- No note, rest or bar is added to make a bar fit. A bar that does not add up is reported.
- When a bar is wrong and the reader itself saw a likely second reading of a length, that reading may be taken; the note is marked `uncertain`. Three equal notes in a bar that is too long become a triplet only if exactly one place fits, also marked.
- What cannot be read is `unresolved`. A key or metre that was not read is asked for before the notes are used.
- `confidence` is the product of the network's own probabilities. It is not adjusted for display.

## Status of a note
`auto`, `uncertain` (a reason is stored), `edited`, `confirmed`, `unresolved`. Reading a page again keeps edited and confirmed notes.

## What is not read
Two voices on one staff, chords (the top note is kept and the place reported), bass clef and other clefs, tablature, lyrics, chord names, tremolo, handwritten music, jumps (Segno, Coda, D.C.), tempo marks and hairpins. Swing and similar signs stay for the person to add.

## Project file `.t17score`
A ZIP with `project.json`, `score.json`, `score.txt`, the original pictures, `scan/N.json` and `review/issues.json`. The version is checked; names, sizes and compression ratio are limited.
