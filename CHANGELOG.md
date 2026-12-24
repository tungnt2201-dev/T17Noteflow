# Changelog

The version is shown at the bottom left of the app (`vX.Y.Z · build date`).

## 1.8.0 (2026-12-24)
- Android app (`NoteFlowStudio.apk`, Android 7 and later, phones and tablets, portrait and landscape). It is offline, asks for no permissions and keeps clear of the status and navigation bars.
- Touch layout (`mobile.js`, `mobile.css`): the score is reflowed to the screen width, with paper pages as a second view; exports and printing always use the paper layout.
- While playing, the score glides so that the current line stays near the top. Scrolling by hand pauses this; it resumes after a few seconds or with "Về chỗ đang phát". Turning the device keeps playing.
- Tap a bar to play from it, hold it for start / end of the loop, line break and "Sửa ô nhịp này". Pause and resume.
- Note keypad with automatic barlines, and forms for title, key, time, tempo and instrument.
- The desktop layout is unchanged, `release/NoteFlowStudio.exe` is still 1.7.0.

## 1.7.0 (2026-12-22)
- Ctrl + mouse wheel (or a trackpad pinch) zooms only the score, around the pointer. The rest of the window keeps its size. Zooming in past the window width now works, with scrolling.
- The left panel can be made wider or narrower by dragging its right edge; double-click restores the default width.
- Font and size (10-40) of the text editor.
- "Nghỉ giữa mỗi lần lặp": rest of 0-60 seconds before each repeat, with a countdown on the score.
- Undo / Redo buttons (Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z) for the last 100 edits, including line breaks set by clicking a bar and opening another song.

## 1.6.0 (2026-12-22)
- "Cỡ chữ dưới nốt": size of the labels under the notes, 60-230% of the default; it follows the staff size. Tempo, directions, endings and bar numbers keep their own size.
- "Cỡ chữ tên bài": size of the song title, 6-60 pt on paper. A title too long for the page is shrunk to fit one line, and the size used is shown.
- Both apply on screen, in print and in PDF, SVG and PNG, and are remembered. MusicXML carries the title size.

## 1.5.0 (2026-12-20)
- Library "Thư viện của tôi": save the song you are writing (Ctrl+S), reopen, rename, delete. Kept after closing the app. Source can still be exported as .txt from the export menu.
- Colours and icon follow the T17 app family (navy to blue, new T17NOTE icon).
- Line spacing option (Rộng / Vừa / Sát, default Vừa).
- Staff size modes: fixed, fit one page, fit width, with a min and max percentage.
- Playback: start and end bar (inputs or right-click a bar), repeat off / forever / N times, speed 50-125%, optional progress fill per note (bar under the note or tinted background).
- Sounds: Sax alto C (default), Sax alto B, Piano.
- Alto sax: `Instrument=alto sax` (written pitch, sounding a major sixth lower, range warnings), `Pitch=concert`.
- Repeats and jumps: `|: :|`, `:|x3`, `[1 [2` endings, `@segno @coda @fine @tocoda @dc @ds` (with -fine / -coda), `R*4`, `%`; playback follows them.
- Articulations and ornaments after a note: `. > ^ = fer tr gl / \ ^/`, grace notes `{A4}B4`, breath mark `'`; dynamics `@mf`, hairpins `@cresc( @)`, `@text "..."`, `@rit`, `@atempo`.

## 1.4.0 (2026-12-20)
- Version and build date shown at the bottom left. If the page, the parser and the app script come from different versions (stale browser cache), the label turns red and says so.
- Scripts are loaded with a `?v=` suffix so a new version is never served from an old cache.

## 1.3.0 (2026-12-20)
- Slurs with `( )`; tie wording fixed in messages.

## 1.2.0 (2026-12-20)
- Tuplets with `_` (2 to 9 notes, bracket and number).

## 1.1.0 (2026-12-20)
- Labels under notes: typed token, letter name, solfège, solfège with octave.

## 1.0.0 (2026-12-20)
- Text to score engraving with Verovio, line break modes, export PDF/SVG/PNG/MusicXML/MIDI, portable Windows exe.
