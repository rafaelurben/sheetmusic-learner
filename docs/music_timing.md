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

The bpm is defined as the number of beats per minute. I made the **decision** to use the time signature denominator as
the beat unit. For example, in a 4/4 time signature, the beat unit is a quarter note, so the bpm would indicate how
many quarter notes are played per minute. In a 6/8 time signature, the beat unit is an eighth note, so the bpm would
indicate how many eighth notes are played per minute.

## Decision: synchronization

Because browser timers are not perfectly accurate for security reasons (fingerprinting), `Date.now()` is not precise.
That means simultaneous playback on multiple clients will not be perfectly in sync, but it will be close enough for the
purpose of this project. Implementing a more complex synchronization mechanism would add too much complexity for this
project.
