# Dictionary

This glossary defines the standard English (`en`) and German (`de`) domain terminology used across
**sheetmusic-learner** (UI, documentation, and translations).

> **German style convention:** User-facing German copy uses the informal **Du** form.

## Core Entities

| DE               | EN             | Description                                                          |
|------------------|----------------|----------------------------------------------------------------------|
| Stück            | Piece          | A piece of musical work.                                             |
| Komponist:in     | Composer       | The composer of a piece.                                             |
| Partitur         | Score          | The sheet music of a piece.                                          |
| Notenblatt       | Score Sheet    | A single page/image of a piece's score.                              |
| Zeile / System   | Staff / Stave  | A single instrument's part in a score (en: [1] / de: [2]).           |
| Raum             | Room           | A virtual place where collaborative learning happens.                |
| Benutzer:in      | User           | A registered user of the application.                                |
| Chat             | Chat           | Real-time text messaging inside a room.                              |

## Musical Structure

| DE                     | EN                 | Description                                                                 |
|------------------------|--------------------|-----------------------------------------------------------------------------|
| Takt                   | Bar / Measure      | A single musical measure within a piece.                                    |
| Schlag / Zählzeit      | Beat               | A single beat within a bar.                                                 |
| Abschnitt              | Section            | A named range of bars (e.g. Verse, Chorus) used for navigation & playback.  |
| Taktart                | Time Signature / Meter | The meter of a passage (e.g. 4/4, 3/4, 6/8).                            |
| Taktwechsel            | Meter Change       | A change of time signature starting at a specific bar.                      |
| Tempo                  | Tempo              | The playback speed of a passage, defined in BPM.                            |
| BPM                    | BPM                | Beats per minute.                                                           |
| Tempoübergang          | Tempo Ramp         | A gradual tempo change (accelerando / ritardando) between two positions.    |
| Tempokurve             | Tempo Curve        | The interpolation curve of a tempo ramp (e.g. linear, ease-in/out).         |
| Wiederholung           | Repeat             | A repeated range of bars in the piece structure.                            |
| Wiederholungsregel     | Repeat Rule        | A rule defining start bar, end bar, and repeat count.                       |
| Pause                  | Pause              | A fermata or timed pause inserted after a bar.                              |
| Pausenregel            | Pause Rule         | A rule defining a pause duration after a specific bar.                      |
| Taktverschiebung       | Bar Shift          | Inserting or removing bars and shifting subsequent structure events.        |
| Zeitachse              | Timeline           | Visual strip showing bars, sections, meter, tempo, and repeat markers.      |
| Markierung / Overlay   | Overlay            | A visual region mapped onto a score sheet page (e.g. bar/section bounds).   |

## Playback & Metronome

| DE                    | EN                  | Description                                                            |
|-----------------------|---------------------|------------------------------------------------------------------------|
| Player                | Player              | The synchronized score sheet playback view.                            |
| Wiedergabe            | Playback            | Playing, pausing, and navigating through a piece in real time.         |
| Tempofaktor           | Tempo Multiplier    | Playback speed factor applied to the piece's base tempo (e.g. 0.75×).  |
| Metronom              | Metronome           | Beat timing indicator synchronized with playback.                      |
| Visuelles Metronom    | Visual Metronome    | Animated beat indicator showing the current beat and tempo.            |
| Auditives Metronom    | Auditive Metronome  | Click sound played on each beat via the Web Audio API.                 |
| Positionszeiger       | Visual Cursor       | Indicator showing the current playback position on the score sheet.    |
| Vollbild              | Fullscreen          | Fullscreen display mode for the player.                                |

## Access Control & Visibility

| DE            | EN           | Description                                                                   |
|---------------|--------------|-------------------------------------------------------------------------------|
| Berechtigung  | Permission   | Access level granted to a user for a piece or room.                           |
| Eigentümer:in | Owner        | Full control, including managing permissions, visibility, and deletion.       |
| Bearbeiter:in | Editor       | Can edit piece content/structure or control room playback and piece choice.   |
| Leser:in      | Reader       | Read-only access to a piece or visitor access in a room.                      |
| Öffentlich    | Public       | Accessible via direct link by any authenticated user.                         |
| Auffindbar    | Discoverable | Listed in the public overview list (requires public visibility).              |
| Privat        | Private      | Accessible only to users with explicit permissions.                           |

## Versioning & Administration

| DE              | EN             | Description                                                        |
|-----------------|----------------|--------------------------------------------------------------------|
| Version         | Revision       | An audited historical snapshot of a piece or room.                 |
| Verlauf         | History        | Chronological list of revisions for a piece.                       |
| Zurücksetzen    | Revert         | Restore a piece to an earlier revision in its history.             |
| Wiederherstellen| Restore        | Recover a previously deleted piece or room (admin action).         |
| Verwaltung      | Administration | Admin area for managing users, pieces, and rooms.                  |

[1]: https://en.wikipedia.org/wiki/Staff_(music)#Ensemble_staves
[2]: https://de.wikipedia.org/wiki/Notensystem_(Musik)
