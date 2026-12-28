# music timing

The metronome logic is run entirely on the frontend and is based on a start timestamp.

## metronome logic

`frontend/src/service/metronomeUtils.ts` compiles a piece's `PieceStructureDto` (its 1-indexed `(bar, beat)` timeline
of `meterChanges`, `tempoEvents`, `repeatRules`, `pauseRules`, and visual `sections`) into a flat beat playlist and
section-highlight timing schedule:

- **Repeat, volta & pause unrolling (`unrollPlaybackBars`)**: expands disjoint and strictly nested `repeatRules`
  (including optional 1st/2nd/nth ending `voltas`) starting from `lastPlayBar`, stopping immediately after any matching
  `pauseRule` (`afterBar`, optional `onPass`).
- **Step & gradual tempo evaluation (`evaluateBpmAt`)**: supports constant step changes (`SET`) and gradual
  *accelerandi* / *ritardandi* (`RAMP`) starting or ending at any bar and fractional beat. For ramps, each beat's BPM is
  sampled at the beat midpoint ($u = (i + 0.5) / B$) using the selected `TempoCurve` template (`LINEAR`, `EASE_IN`,
  `EASE_OUT`, `EASE_IN_OUT`, `EXPONENTIAL`).
- **Beat accent patterns (`beatPattern`)**: each `meterChange` may optionally specify a string of length `numerator`
  composed of `B` (high downbeat), `X` (accented low click), `x` (normal low click), and `-` (silent beat). When
  omitted, it defaults to `B` followed by `numerator - 1` `x` beats. Both main playback and count-in respect the active
  pattern, and the UI displays each beat as a level bar (full, two-thirds, one-third, or empty).

`frontend/src/service/metronomeService.ts` uses the compiled playlist to schedule Web Audio API ticks relative to the
room's `lastPlayTimestamp`.

## Decision: bpm

The bpm is defined as the number of beats per minute. I made the **decision** to always store BPM relative to the time
signature denominator as the beat unit. For example, in a 4/4 time signature, the stored beat unit is a quarter note, so
the stored BPM indicates how many quarter notes are played per minute. In a 6/8 time signature, the stored beat unit is
an eighth note, so the stored BPM indicates how many eighth notes are played per minute.

### BPM display unit (`bpmDisplayUnit`)

Each `meterChange` may optionally specify a `bpmDisplayUnit` (`WHOLE`, `DOTTED_HALF`, `HALF`, `DOTTED_QUARTER`,
`QUARTER`, `DOTTED_EIGHTH`, `EIGHTH`, `SIXTEENTH`) to control how BPM is displayed and edited in the UI (for example,
dotted quarters in `6/8` or quarters in `7/16`). When `null`, it defaults to the meter's denominator.

Because BPM is always stored in denominator-relative units, changing `bpmDisplayUnit` never alters playback speed—only
presentation and editor input conversion:

$$\text{displayBpm} = \frac{\text{storedBpm}}{\text{denominator} \times U}, \qquad \text{storedBpm} = \text{displayBpm} \times (\text{denominator} \times U)$$

where $U$ is the selected display unit's duration in whole notes (e.g. $U = \frac{3}{8}$ for `DOTTED_QUARTER`, so in
`6/8` a stored tempo of `180` eighth-note BPM is displayed and edited as `60` dotted-quarter BPM).

## Decision: synchronization

Because browser timers are not perfectly accurate for security reasons (fingerprinting), `Date.now()` is not precise.
That means simultaneous playback on multiple clients will not be perfectly in sync, but it will be close enough for the
purpose of this project. Implementing a more complex synchronization mechanism would add too much complexity for this
project.
