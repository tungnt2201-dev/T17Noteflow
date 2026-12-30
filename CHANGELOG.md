# Changelog

The version is shown at the bottom left of the app (`vX.Y.Z · build date`).

## 2.3.0 (2026-12-30)
- The saxophone of the practice screen looks like a real one: our own 3D model, golden, upright, same size as before. All 23 keys can be seen, none is hidden behind another. Pressed keys are blue for the left hand and green for the right.
- Fixed: after stopping and choosing another bar, the light blue background stayed on the old bar.
- Fixed: the buttons in the ⋮ menu of the scan review were plain grey.
- The Windows exe is still 2.1.0.

## 2.2.0 (2026-12-29)
- Practice screen redone to be understood at a glance: every button has a word under it, the state of click, repeat and note names is written on the buttons, and a short guide opens the first time (later with "Cách dùng").
- Repeat: "Lặp đoạn" offers 2 or 4 bars from here, the whole song, or choosing the first and last bar by tapping the score. Tapping a bar outside the part turns the repeat off.
- The saxophone stands upright beside the score, larger and with its outline, left and right hand named. The music is a little smaller to make room (A− / A+ in "Thêm").
- At a rest the drawing shows the next note instead of an empty instrument.
- New metronome sounds: wood block (standard), drum sticks, soft beep, chosen and heard in "Thêm".
- Options are in a panel of their own, each with a line of explanation. Slow, medium and original speed in one tap.
- The Windows exe is still 2.1.0.

## 2.1.1 (2026-12-29)
- Android: a "Lưu" button in the top bar of Soạn. Before, saving was only inside the song list, while the empty library told you to press Lưu in the editor. "Lưu thành…" is now also in the ⋮ menu.
- The Windows app already had the button and stays at 2.1.0.

## 2.1.0 (2026-12-28)
- Playback no longer stalls on phones. Every different note of a song is worked out once in the background and then played like a short recording, instead of building some twenty audio nodes per note while playing. The song is prepared before Play is pressed, and notes are handed over up to 8 seconds ahead.
- When Android stops the sound, playback resumes by itself, if needed with a new audio device, from the same bar.
- Android editor: the note keypad is gone. Text is typed on the keyboard of the phone, with one row of characters (| - ~ _ ( ) ...) above it. The player hides while the keyboard is open.
- Build for Android: every file of the app keeps its helper names to itself. Before, two files could pick the same short name and the score would not be drawn; a test now covers this.
- A small phone with the keyboard open no longer switches to the layout for a phone lying down.
- Clearer controls on phones and tablets, light and dark: outlined buttons, stronger colours, the current area marked in the bottom bar. In dark mode it was not visible that the metronome was on.

## 2.0.0 (2026-12-28)
**Scan to Score**: from a picture of printed music to a song you can edit, hear and practise. Offline on Windows and Android.
- New areas: Thư viện, Soạn, Scan, Luyện tập, Cài đặt. The editor and all its functions are as before. Library, Scan and Practice also in English.
- Input: camera, JPG / PNG / WEBP (several at once), PDF (choose pages), MusicXML and MXL. Pages can be reordered, turned, cropped, replaced, straightened by four corners and read again one by one. The original picture is never changed.
- "T17 Classic OMR", a built-in reader for one line of music in treble clef. Doubtful notes are marked, nothing is invented to fill a bar.
- Large photos (48 megapixels) are opened with much less memory.
- Optional reader, installed from a `.t17model` file in Settings, clearly better on photos. Its SHA-256 is checked before use.
- Review: picture, symbols and score side by side, linked, with the list of places to check. Corrections are kept when a page is read again.
- The app asks whether the source is written for alto sax or in concert pitch, so nothing is transposed twice.
- Practice: count-in, metronome, speed, loop, large score, fingering of the current note, settings remembered per song.
- Export adds MXL and the project file `.t17score` (pictures, notes and corrections).
- Android 8 or later (was 7), targets API 36, no system permission asked for. Works with WebViews from 2018 on.
- Windows: settings of the new areas are kept in a file next to the user's data.
- Google Fonts link removed: the page no longer asks the network for anything.
- New file names: `T17NoteFlowStudio.exe`, `T17NoteFlowStudio-AltoSax.apk`. The Android package and signing key are the same, so it installs over 1.8.0.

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
