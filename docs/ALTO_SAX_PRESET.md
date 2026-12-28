# Alto sax preset

- Written range Bb3 to F#6 (`Range=` choices: with high F#, without high F#, altissimo). Notes outside are reported, never moved.
- The sax sounds a major sixth (9 semitones) lower than written.

## Where the source is written
Asked before the notes are used:

| Choice | Notes on the score | Sound |
|---|---|---|
| Written for alto sax (default) | as printed | 9 semitones lower |
| Concert pitch (piano, voice, guitar) | 9 semitones higher, key signature too | as printed |
| Keep as it is | as printed | as printed |

The three modes are tested through text, MusicXML and playback, so a transposition cannot happen twice (`tests/score.test.cjs`).

## Defaults
Tempo 80 and 4/4 are proposed only when nothing was read, and shown as defaults. An unread key signature must be chosen by the person.

## Fingerings
`app/ui/fingering.js`, written Bb3 to F#6, standard fingering first, then common alternates (bis, side B flat, side C, front E and F, chromatic F sharp). Checked against the Woodwind Fingering Guide ([first octave](https://www.wfg.woodwind.org/sax/sax_bas_1.html), [second octave](https://www.wfg.woodwind.org/sax/sax_bas_2.html), [alternates 1](https://www.wfg.woodwind.org/sax/sax_alt_1.html), [2](https://www.wfg.woodwind.org/sax/sax_alt_2.html)). The drawing is our own vector diagram.
