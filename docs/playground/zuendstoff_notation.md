# Zündstoff Notation & Audio Reference

This document summarizes the **Zündstoff** Swiss drumming notation rules (STPV / KlaKom *Merkblatt für Komponisten 2020*, Section 3 & *Anhang*) and the corresponding synthesized audio behavior implemented in the `/playground/builder` prototype.

---

## 1. Staff & Hand Placement

Zündstoff uses a **single horizontal staff line** to encode sticking visually:

- **Right hand (`R`)**: Notehead sits directly **above** the staff line (bottom edge touching the line).
- **Left hand (`L`)**: Notehead hangs directly **below** the staff line (top edge touching the line).

Whole notes (`1`) and half notes (`1/2`) use hollow noteheads positioned the same way above/below the line; quarter (`1/4`), eighth (`1/8`), sixteenth (`1/16`), thirty-second (`1/32`), and sixty-fourth (`1/64`) notes use solid noteheads.

---

## 2. Stems, Flags, Beams & Spacing

- **Stems**: All stems (for both right-hand and left-hand notes) point **downward from the left edge** of the notehead. Whole notes have no stem.
- **Unbeamed flags**: Eighth (1 flag), sixteenth (2 flags), and thirty-second (3 flags) notes have curved flags extending to the right from the bottom of the downward stem.
- **Proportional spacing (*KlaKom Anhang Abb. 1*)**: Horizontal distances between notes are proportional to their rhythmic duration so note lengths are immediately readable.
- **Automatic beaming / *Notenpakete* (*KlaKom Anhang Abb. 2*)**:
  - Notes are grouped into beat-sized packages according to the time signature (e.g., quarter-note packages in `2/4`, `3/4`, `4/4`; dotted-quarter packages in `6/8`, `9/8`, `12/8`).
  - Beamable rests (`1/8`..`1/64`) at the start or interior of a *Notenpaket* stay packaged under the primary 8th beam (lowered beneath the staff line, with the beam starting directly under any leading pause), while secondary beams break cleanly into stubs on adjacent notes.
  - Avoid beaming across beat boundaries (such as combining two quarter beats into one package).
- **32nd-note separation (*KlaKom Anhang Abb. 4*)**:
  - When 32nd notes appear alongside 16ths or 8ths inside the same *Notenpaket*, secondary beams (16th/32nd) are broken at 8th-note boundaries so the 32nd subdivision is connected to the rest of the package by a single 8th beam for readability.
- **Rests**: Standard rest glyphs centered on the single line (whole rest hanging below the line, half rest sitting above the line, quarter, 8th, 16th, 32nd, 64th), all supporting augmentation dots.
- **Exact duration math**: All note and rest durations (`1`, `1/2`, `1/4`, `1/8`, `1/16`, `1/32`, `1/64` and dotted variants) are represented as exact rational fractions (`Fraction`), and bars cannot overflow their active time signature.

---

## 3. Single-Note Ornaments (*Schlepp* & *Doublé*)

Both ornaments are marked above the notehead with a **fixed-length vertical line starting directly at the top of the notehead** (same line length on both right-hand and left-hand notes).

| Ornament | Visual Marker | Audio / Sticking Behavior (Right-Handed Example) |
| --- | --- | --- |
| **Schlepp** | Short vertical line rising from the top of the notehead. | 1 quiet (*piano*) opposite-hand grace stroke (`L`, ~28 ms before the beat) followed by the main hit (`R` on the beat). |
| **Doublé** | Short vertical line with a right-pointing flag rising from the top of the notehead. | 1 quiet **same-hand** stroke (`R`) ~1/16 note before the main note, followed by a **Schlepp** (`L`, ~28 ms before) and the main hit (`R` on the beat). |

Left-handed *Schlepp* and *Doublé* are exact mirrors (`R` grace before `L` main; `L` ~1/16 early + `R` Schlepp + `L` main).

### Additional Uncounted Ghost Notes
In addition to *Schlepp*, *Doublé*, and *Rufe*, five common uncounted ghost-note figures are supported (reference: `Creativa.pdf`):

| Figure | Visual Notation | Audio / Sticking Behavior |
| --- | --- | --- |
| **Single *Vorschlag*** | Single small grace note before the main note connected with a plain *Bindebogen*. | Open *Schlepp*: quiet opposite-hand grace stroke ~60 ms before the main hit. |
| **Single *Nachschlag*** | Single small grace note after the main note (same hand) connected with a plain *Bindebogen*. | Played like a double hit: quiet same-hand stroke ~40 ms after the main hit. |
| **Double hit between two notes** | Pack of **two beamed 16th ghost notes** (no tremolo slashes, no *Bindebogen*) after the note. | Two rapid opposite-hand hits spaced in the second half of the gap before the next note (similar to a *gebundener 3er-Ruf*). |
| **Double hit before a note** | Pack of **two beamed 16th ghost notes** on the **opposite hand** (no tremolo slashes) with a plain *Bindebogen* from the **1st ghost note** to the main note. | Two rapid opposite-hand hits (~75 ms & ~35 ms before the main note), closer to the main hit than a between-notes double hit. |
| **Double hit after a note (opposing hands)** | Pack of **two beamed 16th ghost notes** on **opposing hands** (e.g. `L` + `R` after `R`) with a plain *Bindebogen* from the **main note** to the **2nd ghost note**. | Rapid alternating roll-off after the main hit (e.g. `R` main, `L` at +40 ms, `R` at +80 ms = `RLR`). |

---

## 4. Rufe (*Auftakt-Rufe* & *Gebundene Rufe*)

A **Ruf** is an odd-numbered roll figure (`3`, `5`, `7`, `9`, `11`, …, up to **`33er`**) that always ends on a **counted** landing note (*Abschlag*). A Ruf never ends on an uncounted note; it may cross barlines and span across intervening pauses (e.g., a *gebundener 9er-Ruf* spanning a quarter note plus a 16th pause into the landing note).

### General Notation Rules & Multi-Glyph Tremolo Decomposition
- The tremolo ghost note(s) represent the exact `N - 1` double-stroke **32nd notes** of the roll.
- Whenever `N - 1` cannot be written as a single standard note value, it is decomposed into **two tremolo ghost notes** (smallest first), with the second glyph flipping to the **opposite hand** whenever the first glyph contains an odd number of double-stroke pairs (`strokes % 4 === 2`):
  - `5er-Ruf` (`4 × 1/32 = 1/8`): 8th ghost note with **2 slashes** (`4`).
  - `7er-Ruf` (`6 × 1/32 = 3/16`): dotted 8th ghost note with **2 slashes** (`6`).
  - `9er-Ruf` (`8 × 1/32 = 1/4`): quarter ghost note with **3 slashes** (`8`).
  - `11er-Ruf` (`10 × 1/32`): **16th with 1 slash (`2`)** + **quarter with 3 slashes on the opposite hand (`8`)**.
  - `13er-Ruf` (`12 × 1/32 = 3/8`): dotted quarter ghost note with **3 slashes** (`12`).
  - `23er-Ruf` (`22 × 1/32`): **dotted 8th with 2 slashes (`6`)** + **half note with 3 slashes on the opposite hand (`16`)**.
  - `33er-Ruf` (`32 × 1/32 = 1/1`): whole ghost note with **3 slashes** (`32`).
- The **Bindebogen** (slur arch above the staff with the odd number `N` centered underneath) always connects the start of the tremolo to the counted **Abschlag**.

### A. Auftakt-Ruf (Double-Hit Start)
Typically used when `(N - 1) % 4 === 0` (e.g., `5er`, `9er`, `13er`), starting directly on a double hit with a *Schlepp*.

- **Visual**: Ghost note(s) with tremolo slashes **and a Schlepp** on the first ghost note, placed before the counted *Abschlag*, connected to the *Abschlag* by the *Bindebogen* showing `N`.
- **Timing**: Begins `(N - 1)` 32nd notes before the *Abschlag* (so a `5er`-Auftakt-Ruf begins an **8th note** before the hit; a `9er`-Auftakt-Ruf begins a **quarter note** before the hit).
- **Example — Right-handed Auftakt `5er-Ruf` (6 physical hits)**:
  1. `L` — quiet *Schlepp* (~28 ms before the first double hit)
  2. `R R` — right double hit (ghost with tremolo, 2 × 32nd)
  3. `L L` — left double hit (part of tremolo, 2 × 32nd)
  4. `R` — *Abschlag* (counted landing note)

### B. Gebundene Rufe (Two Types Based on Start/End Hand)
Depending on the combination of the starting hand (*Einschlag*), the landing hand (*Abschlag*), and `(N - 1) % 4`, a *gebundener Ruf* takes one of two physical forms:

| `(N - 1) % 4` | Start & End Hand | Type | Physical Sticking Examples |
| --- | --- | --- | --- |
| `0` (`5`, `9`, `13`, …, `33`) | **Opposite** (`R → L` or `L → R`) | **Single *Einschlag*** | `R LL RR L`, `L RR LL R` (`N + 1` hits; *Einschlag* not counted) |
| `2` (`7`, `11`, `15`, …, `31`) | **Same** (`R → R` or `L → L`) | **Single *Einschlag*** | `R LL RR LL R`, `L RR LL RR L` (`N + 1` hits; *Einschlag* not counted) |
| `0` (`5`, `9`, `13`, …, `33`) | **Same** (`R → R` or `L → L`) | **Double *Einschlag*** | `RR LL R`, `LL RR L` (`N` hits; *Einschlag* is part of tremolo) |
| `2` (`7`, `11`, `15`, …, `31`) | **Opposite** (`R → L` or `L → R`) | **Double *Einschlag*** | `RR LL RR L`, `LL RR LL R` (`N` hits; *Einschlag* is part of tremolo) |

#### 1. Single *Einschlag* (*Einschlag* not part of the tremolo)
- **Visual**:
  - The *Einschlag* is drawn as a normal counted note (no tremolo on its stem).
  - Directly after the *Einschlag*, the tremolo ghost note(s) start on `oppositeHand(einschlagHand)` and decompose to `N - 1` strokes (e.g., 16th + quarter for `11er`, dotted 8th + half for `23er`).
  - The *Bindebogen* (showing `N`) starts on the **first ghost note**—not on the *Einschlag*—and ends on the counted *Abschlag*.
- **Audio**: Plays the counted *Einschlag*, followed by `N - 1` double-stroke tremolo hits starting on `oppositeHand(einschlagHand)`, landing on the counted *Abschlag* (`N + 1` total hits).

#### 2. Double *Einschlag* (*Einschlag* is already part of the tremolo)
- **Visual**:
  - The tremolo slashes sit directly on the counted *Einschlag* note itself (no separate ghost note after it), and the *Bindebogen* starts on the *Einschlag* and ends on the counted *Abschlag*.
- **Audio**: The *Einschlag* starts the `N - 1` double-stroke tremolo hits on `einschlagHand`, landing directly on the counted *Abschlag* (`N` total hits).

---

## 5. Unusual Divisions / Tuplets (*Aussergewöhnliche Teilungen*)

Supported non-nested tuplets (*KlaKom Merkblatt 2020, Anhang Abb. 3*):
- **Triplet (`3:2`)**: 3 notes in the time of 2 (e.g., 8th-note triplet spans `1/4`; each 8th sounds as `1/12`).
- **Quintuplet (`5:4`)**: 5 notes in the time of 4 (e.g., 16th-note quintuplet spans `1/4`; each 16th sounds as `1/20`).
- **Sextuplet (`6:4`)**: 6 notes in the time of 4 (e.g., 16th-note sextuplet spans `1/4`; each 16th sounds as `1/24`).

### Notation Rules (*Anhang Abb. 3*)
- The tuplet number (`3`, `5`, `6`) is centered **below the beam**.
- **Boundary ticks (*Begrenzungsstriche*, `\ 3 /`)**:
  - **Omitted** when the tuplet forms a complete, self-contained beamed *Notenpaket* (all notes, matching the beam group's exact boundaries).
  - **Shown** when the tuplet is only part of a larger beamed package, contains rests, or consists of unbeamed notes (e.g. quarter-note triplets).
- Mixed durations and rests are supported inside any tuplet container, while keeping the container's outer metric span exact (`normal / unitDuration`).

---

## 6. Out-of-Scope KlaKom Conventions (For Future Iterations)

Documented in *Merkblatt 2020* / *Anhang* but not yet implemented in the beta builder:

- **Nested Tuplets**: Tuplets inside tuplets.
- **Dynamics & Marcato (*Anhang Abb. 5–7*)**: `pp`–`ff`, crescendi/decrescendi, and marcato (`^`) hits where marcato strokes play *forte* (or crescendo) while unaccented strokes remain *piano*.
- **Layout & Structure (*Section 3*)**: Forced new line per *Vers*, title/composer/year header, metric modulation markings (`♩ = ♪`), and print-ready PDF export.
