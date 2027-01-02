/*
 * (C) 2026. - Rafael Urben
 */

import type { PieceStructureDto } from "@/api/generated/openapi";
import {
  compilePlaybackTimeline,
  type CompiledBeatTiming,
} from "@/service/metronomeUtils.ts";
import { metronomeService } from "@/service/metronomeService.ts";
import { fracToNumber } from "./fraction.ts";
import { getGebundenerRufMode, getPositionedEvents } from "./scoreUtils.ts";
import type { Hand, ScoreBar, ScoreEvent } from "./types.ts";

// ============================================================================
// Editable Ornament Timing Constants
// ============================================================================
/** Fixed ms offset before the hit for Schlepp (used in Schlepp, Doublé, and Auftakt-Ruf). */
export const SCHLEPP_OFFSET_MS = 28;

/** All other Vorschläge & Nachschläge are defined in multiples of a 32nd note (at active BPM). */
export const DOUBLE_ORNAMENT_EARLY_32NDS = 2; // x 1/32 before main note
export const VORSCHLAG_32NDS = 1; // x 1/32 before main note
export const DOUBLE_BEFORE_FIRST_32NDS = 1.5; // x 1/32 before main note
export const DOUBLE_BEFORE_SECOND_32NDS = 0.75; // x 1/32 before main note
export const NACHSCHLAG_32NDS = 1; // x 1/32 after main note
export const DOUBLE_AFTER_FIRST_32NDS = 0.75; // x 1/32 after main note
export const DOUBLE_AFTER_SECOND_32NDS = 1.5; // x 1/32 after main note

/** Double-hit between two notes (as fractions of the gap between the two notes). */
export const DOUBLE_BETWEEN_FIRST_GAP_RATIO = 1 / 3;
export const DOUBLE_BETWEEN_SECOND_GAP_RATIO = 2 / 3;
// ============================================================================

export interface ScheduledDrumHit {
  offsetMs: number;
  hand: Hand;
  gain: number;
  isGrace?: boolean;
}

export interface ScheduledEventSpan {
  barNumber: number;
  eventId: string;
  startMs: number;
  endMs: number;
}

export interface CompiledDrumPlayback {
  hits: ScheduledDrumHit[];
  spans: ScheduledEventSpan[];
  totalDurationMs: number;
  countInDurationMs: number;
}

interface UnrolledBarBeats {
  barNumber: number;
  numerator: number;
  denominator: number;
  beats: CompiledBeatTiming[];
}

function groupBeatsByUnrolledBar(
  beatTimings: CompiledBeatTiming[],
): UnrolledBarBeats[] {
  const result: UnrolledBarBeats[] = [];
  let current: UnrolledBarBeats | null = null;

  for (const bt of beatTimings) {
    if (bt.isCountIn) continue;
    if (
      !current ||
      bt.beatIndex === 0 ||
      current.barNumber !== bt.bar ||
      current.beats.length >= current.numerator
    ) {
      current = {
        barNumber: bt.bar,
        numerator: bt.numerator,
        denominator: bt.denominator,
        beats: [bt],
      };
      result.push(current);
    } else {
      current.beats.push(bt);
    }
  }

  return result;
}

function interpolateBeatTimeMs(
  barBeats: UnrolledBarBeats,
  beatPosition: number,
): number {
  const { beats } = barBeats;
  if (beats.length === 0) return 0;

  if (beatPosition <= 0) {
    return beats[0].offsetMs;
  }

  const last = beats[beats.length - 1];
  if (beatPosition >= beats.length) {
    return last.offsetMs + last.durationMs;
  }

  const beatIdx = Math.floor(beatPosition);
  const fracInBeat = beatPosition - beatIdx;
  const bt = beats[Math.min(beatIdx, beats.length - 1)];
  return bt.offsetMs + fracInBeat * bt.durationMs;
}

function oppositeHand(hand: Hand): Hand {
  return hand === "right" ? "left" : "right";
}

function diddleHandAt(startHand: Hand, strokeIdx: number): Hand {
  // Double-stroke roll sticking: RR LL RR LL ...
  return Math.floor(strokeIdx / 2) % 2 === 0
    ? startHand
    : oppositeHand(startHand);
}

/**
 * Compiles drum hit timestamps and visual highlight spans aligned with `compilePlaybackTimeline`.
 */
export function compileDrumPlayback(
  structure: PieceStructureDto,
  bars: ScoreBar[],
  options: {
    startBar?: number;
    tempoMultiplier?: number;
    countIn?: boolean;
  } = {},
): {
  timeline: ReturnType<typeof compilePlaybackTimeline>;
  drum: CompiledDrumPlayback;
} {
  const timeline = compilePlaybackTimeline(
    structure,
    options.startBar ?? 1,
    options.tempoMultiplier ?? 1,
    options.countIn ?? false,
  );

  const barMap = new Map<number, ScoreBar>();
  for (const bar of bars) {
    barMap.set(bar.barNumber, bar);
  }

  const unrolledBars = groupBeatsByUnrolledBar(timeline.beatTimings);
  const hits: ScheduledDrumHit[] = [];
  const spans: ScheduledEventSpan[] = [];

  // Flatten all unrolled events first so gebundene Rufe can span across intervening rests & barlines
  interface UnrolledEventEntry {
    barNumber: number;
    event: ScoreEvent;
    startMs: number;
    endMs: number;
    avgBeatMs: number;
    denominator: number;
  }

  const unrolledEvents: UnrolledEventEntry[] = [];
  for (const ub of unrolledBars) {
    const scoreBar = barMap.get(ub.barNumber);
    if (!scoreBar) continue;

    const positioned = getPositionedEvents(scoreBar);
    const avgBeatMs =
      ub.beats.reduce((sum, b) => sum + b.durationMs, 0) /
      Math.max(1, ub.beats.length);

    for (const item of positioned) {
      const startBeatPos = fracToNumber(item.offset) * ub.denominator;
      const endBeatPos = fracToNumber(item.endOffset) * ub.denominator;
      const startMs = interpolateBeatTimeMs(ub, startBeatPos);
      const endMs = interpolateBeatTimeMs(ub, endBeatPos);

      spans.push({
        barNumber: ub.barNumber,
        eventId: item.event.id,
        startMs,
        endMs,
      });

      unrolledEvents.push({
        barNumber: ub.barNumber,
        event: item.event,
        startMs,
        endMs,
        avgBeatMs,
        denominator: ub.denominator,
      });
    }
  }

  for (let idx = 0; idx < unrolledEvents.length; idx++) {
    const entry = unrolledEvents[idx];
    if (entry.event.type !== "note") {
      continue;
    }

    const { event, startMs, endMs, avgBeatMs, denominator } = entry;
    const hand: Hand = event.hand ?? "right";
    const wholeNoteMs = avgBeatMs * denominator;
    const thirtySecondMs = wholeNoteMs / 32;

    // 1. Auftakt-Ruf (double-hit start: Schlepp + N - 1 strokes spaced as 32nds before Abschlag)
    if (event.uncountedRufBefore) {
      const { strokeCount, startHand } = event.uncountedRufBefore;
      const preStrokes = Math.max(2, strokeCount - 1);
      const totalPreMs = preStrokes * thirtySecondMs;
      const firstTremoloMs = startMs - totalPreMs;

      const schleppMs = firstTremoloMs - SCHLEPP_OFFSET_MS;
      if (schleppMs >= 0) {
        hits.push({
          offsetMs: schleppMs,
          hand: oppositeHand(startHand),
          gain: 0.34,
          isGrace: true,
        });
      }

      for (let i = 0; i < preStrokes; i++) {
        const t = firstTremoloMs + i * thirtySecondMs;
        if (t >= 0) {
          hits.push({
            offsetMs: t,
            hand: diddleHandAt(startHand, i),
            gain: 0.48 + (0.2 * i) / Math.max(1, preStrokes - 1),
            isGrace: i > 0,
          });
        }
      }
    }

    // 2. Single-note ornaments (Schlepp / Doublé) & uncounted ghost notes before
    if (event.ornament?.kind === "schlepp") {
      const graceMs = Math.max(0, startMs - SCHLEPP_OFFSET_MS);
      hits.push({
        offsetMs: graceMs,
        hand: oppositeHand(hand),
        gain: 0.34,
        isGrace: true,
      });
    } else if (event.ornament?.kind === "double") {
      const earlyMs = Math.max(
        0,
        startMs - DOUBLE_ORNAMENT_EARLY_32NDS * thirtySecondMs,
      );
      const schleppMs = Math.max(0, startMs - SCHLEPP_OFFSET_MS);
      hits.push({
        offsetMs: earlyMs,
        hand,
        gain: 0.36,
        isGrace: true,
      });
      hits.push({
        offsetMs: schleppMs,
        hand: oppositeHand(hand),
        gain: 0.34,
        isGrace: true,
      });
    }

    if (event.ghostBefore?.kind === "vorschlag") {
      const vorschlagMs = Math.max(
        0,
        startMs - VORSCHLAG_32NDS * thirtySecondMs,
      );
      hits.push({
        offsetMs: vorschlagMs,
        hand: event.ghostBefore.hand,
        gain: 0.38,
        isGrace: true,
      });
    } else if (event.ghostBefore?.kind === "double-before") {
      const opp = oppositeHand(hand);
      const firstMs = startMs - DOUBLE_BEFORE_FIRST_32NDS * thirtySecondMs;
      const secondMs = startMs - DOUBLE_BEFORE_SECOND_32NDS * thirtySecondMs;
      if (firstMs >= 0) {
        hits.push({
          offsetMs: firstMs,
          hand: opp,
          gain: 0.38,
          isGrace: true,
        });
      }
      if (secondMs >= 0) {
        hits.push({
          offsetMs: secondMs,
          hand: opp,
          gain: 0.44,
          isGrace: true,
        });
      }
    }

    // 3. Main note (Einschlag) + optional Gebundener Ruf (spanning any intervening rests)
    let nextNoteEntry: UnrolledEventEntry | null = null;
    for (let j = idx + 1; j < unrolledEvents.length; j++) {
      if (unrolledEvents[j].event.type === "note") {
        nextNoteEntry = unrolledEvents[j];
        break;
      }
    }

    if (event.countedRufToNext) {
      const { strokeCount } = event.countedRufToNext;
      const endHand: Hand = nextNoteEntry?.event.hand ?? hand;
      const mode = getGebundenerRufMode(strokeCount, hand, endHand);
      const tremoloStrokes = Math.max(2, strokeCount - 1);
      const landingMs = nextNoteEntry ? nextNoteEntry.startMs : endMs;
      const spanMs = Math.max(20, landingMs - startMs);

      if (mode === "single-einschlag") {
        hits.push({
          offsetMs: startMs,
          hand,
          gain: 0.9,
        });
        const tremoloStartHand = oppositeHand(hand);
        const stepMs = spanMs / (tremoloStrokes + 1);
        for (let i = 0; i < tremoloStrokes; i++) {
          hits.push({
            offsetMs: startMs + (i + 1) * stepMs,
            hand: diddleHandAt(tremoloStartHand, i),
            gain: 0.46 + (0.2 * i) / Math.max(1, tremoloStrokes - 1),
            isGrace: true,
          });
        }
      } else {
        const stepMs = spanMs / tremoloStrokes;
        for (let i = 0; i < tremoloStrokes; i++) {
          hits.push({
            offsetMs: startMs + i * stepMs,
            hand: diddleHandAt(hand, i),
            gain:
              i === 0
                ? 0.78
                : 0.46 + (0.2 * i) / Math.max(1, tremoloStrokes - 1),
            isGrace: i > 0,
          });
        }
      }
    } else {
      hits.push({
        offsetMs: startMs,
        hand,
        gain: 0.9,
      });
    }

    // 4. Uncounted ghost note(s) after the main note
    if (event.ghostAfter?.kind === "nachschlag") {
      hits.push({
        offsetMs: startMs + NACHSCHLAG_32NDS * thirtySecondMs,
        hand: event.ghostAfter.hand,
        gain: 0.48,
        isGrace: true,
      });
    } else if (event.ghostAfter?.kind === "double-between") {
      const landingMs = nextNoteEntry ? nextNoteEntry.startMs : endMs;
      const gapMs = Math.max(40, landingMs - startMs);
      hits.push({
        offsetMs: startMs + gapMs * DOUBLE_BETWEEN_FIRST_GAP_RATIO,
        hand: event.ghostAfter.hand,
        gain: 0.44,
        isGrace: true,
      });
      hits.push({
        offsetMs: startMs + gapMs * DOUBLE_BETWEEN_SECOND_GAP_RATIO,
        hand: event.ghostAfter.hand,
        gain: 0.5,
        isGrace: true,
      });
    } else if (event.ghostAfter?.kind === "double-after-opposing") {
      hits.push({
        offsetMs: startMs + DOUBLE_AFTER_FIRST_32NDS * thirtySecondMs,
        hand: oppositeHand(hand),
        gain: 0.48,
        isGrace: true,
      });
      hits.push({
        offsetMs: startMs + DOUBLE_AFTER_SECOND_32NDS * thirtySecondMs,
        hand,
        gain: 0.55,
        isGrace: true,
      });
    }
  }

  hits.sort((a, b) => a.offsetMs - b.offsetMs);

  return {
    timeline,
    drum: {
      hits,
      spans,
      totalDurationMs: timeline.totalDurationMs,
      countInDurationMs: timeline.countInDurationMs,
    },
  };
}

class DrumSynthEngine {
  private audioContext: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext {
    this.audioContext ??= new AudioContext();
    if (this.audioContext.state !== "running") {
      void this.audioContext.resume();
    }
    if (!this.noiseBuffer) {
      const sampleRate = this.audioContext.sampleRate;
      const length = Math.floor(sampleRate * 0.14);
      const buffer = this.audioContext.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.audioContext;
  }

  private scheduleHit(
    ctx: AudioContext,
    timeSec: number,
    hit: ScheduledDrumHit,
    nodesToStop: AudioScheduledSourceNode[],
  ): void {
    const startSec = Math.max(ctx.currentTime + 0.002, timeSec);
    const velocity = hit.gain;

    // 1. Snare wire noise burst
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(
        hit.hand === "right" ? 2400 : 2100,
        startSec,
      );
      filter.Q.setValueAtTime(1.1, startSec);

      const noiseGain = ctx.createGain();
      const peak = velocity * (hit.isGrace ? 0.35 : 0.55);
      const decaySec = hit.isGrace ? 0.055 : 0.095;
      noiseGain.gain.setValueAtTime(0.0001, startSec);
      noiseGain.gain.linearRampToValueAtTime(peak, startSec + 0.002);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, startSec + decaySec);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);

      noise.start(startSec);
      noise.stop(startSec + decaySec + 0.01);
      nodesToStop.push(noise);
    }

    // 2. Drum shell / head body tone (subtle R/L pitch difference)
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    const baseFreq = hit.hand === "right" ? 215 : 192;
    osc.frequency.setValueAtTime(baseFreq * 1.45, startSec);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, startSec + 0.032);

    const oscGain = ctx.createGain();
    const bodyPeak = velocity * (hit.isGrace ? 0.32 : 0.6);
    const bodyDecay = hit.isGrace ? 0.045 : 0.08;
    oscGain.gain.setValueAtTime(0.0001, startSec);
    oscGain.gain.linearRampToValueAtTime(bodyPeak, startSec + 0.002);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, startSec + bodyDecay);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);

    osc.start(startSec);
    osc.stop(startSec + bodyDecay + 0.01);
    nodesToStop.push(osc);
  }

  public playPreviewHit(hand: Hand): void {
    try {
      const ctx = this.ensureContext();
      this.scheduleHit(
        ctx,
        ctx.currentTime,
        { offsetMs: 0, hand, gain: 0.75 },
        [],
      );
    } catch {
      // Ignore audio errors in environments without Web Audio
    }
  }

  public startPlayback(
    structure: PieceStructureDto,
    bars: ScoreBar[],
    options: {
      startBar?: number;
      tempoMultiplier?: number;
      countIn?: boolean;
      enableMetronome: boolean;
      enableDrums: boolean;
      onProgress?: (
        activeBar: number | null,
        activeEventId: string | null,
      ) => void;
      onComplete?: () => void;
    },
  ): () => void {
    const { timeline, drum } = compileDrumPlayback(structure, bars, {
      startBar: options.startBar,
      tempoMultiplier: options.tempoMultiplier,
      countIn: options.countIn,
    });

    const leadInMs = 80;
    const scheduledStartDate = new Date(Date.now() + leadInMs);

    let stopMetronome: (() => void) | null = null;
    if (options.enableMetronome && timeline.playlist.length > 0) {
      void metronomeService.initializeAudioContext().catch(() => {
        // Ignore resume failure
      });
      stopMetronome = metronomeService.playMetronomePlaylist(
        timeline.playlist,
        scheduledStartDate,
      );
    }

    const activeNodes: AudioScheduledSourceNode[] = [];
    if (options.enableDrums && drum.hits.length > 0) {
      try {
        const ctx = this.ensureContext();
        const baseSec = ctx.currentTime + leadInMs / 1000;
        for (const hit of drum.hits) {
          this.scheduleHit(
            ctx,
            baseSec + hit.offsetMs / 1000,
            hit,
            activeNodes,
          );
        }
      } catch (err) {
        console.error("Failed to schedule drum synth playback:", err);
      }
    }

    const startPerfMs = performance.now() + leadInMs;
    let rafId: number | null = null;
    let stopped = false;

    const tick = () => {
      if (stopped) return;
      const elapsedMs = performance.now() - startPerfMs;
      if (elapsedMs >= drum.totalDurationMs + 80) {
        options.onProgress?.(null, null);
        options.onComplete?.();
        return;
      }

      if (elapsedMs >= 0) {
        // Find active span
        let activeBar: number | null = null;
        let activeEventId: string | null = null;
        for (const span of drum.spans) {
          if (elapsedMs >= span.startMs && elapsedMs < span.endMs) {
            activeBar = span.barNumber;
            activeEventId = span.eventId;
            break;
          }
        }
        options.onProgress?.(activeBar, activeEventId);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      stopped = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      stopMetronome?.();
      for (const node of activeNodes) {
        try {
          node.stop();
        } catch {
          // Ignore already stopped sources
        }
      }
      options.onProgress?.(null, null);
    };
  }
}

export const drumSynthEngine = new DrumSynthEngine();
