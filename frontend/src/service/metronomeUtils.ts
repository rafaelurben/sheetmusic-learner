/*
 * (C) 2026. - Rafael Urben
 */

import type {
  MeterChangeDto,
  PauseRuleDto,
  PieceStructureDto,
  RepeatRuleDto,
  SectionDto,
  TempoCurve,
  TempoEventDto,
} from "@/api/generated/openapi";
import type { PlayerPlaylistItem } from "@/interfaces/player/playerPlaylistItem.ts";
import type { PlayerSectionTiming } from "@/interfaces/player/playerSectionTiming.ts";

export interface MeterInfo {
  numerator: number;
  denominator: number;
}

export interface UnrolledBar {
  bar: number;
  passIndex: number;
  passCount: number;
  willRepeat: boolean;
}

export interface CompiledBeatTiming {
  offsetMs: number;
  durationMs: number;
  bar: number;
  beatIndex: number; // 0-indexed within bar
  numerator: number;
  denominator: number;
  bpm: number;
  isCountIn: boolean;
  sectionId: string | null;
  sectionPosition: number | null;
  passIndex: number;
  passCount: number;
  willRepeat: boolean;
}

export interface CompiledPlaybackTimeline {
  playlist: PlayerPlaylistItem[];
  beatTimings: CompiledBeatTiming[];
  sectionTimings: PlayerSectionTiming[];
  countInDurationMs: number;
  totalDurationMs: number;
  nextSectionPosition?: number;
}

export function getMeterAtBar(
  bar: number,
  meterChanges: MeterChangeDto[],
): MeterInfo {
  let numerator = 4;
  let denominator = 4;
  for (const mc of meterChanges) {
    if (mc.startBar <= bar) {
      numerator = mc.numerator;
      denominator = mc.denominator;
    } else {
      break;
    }
  }
  return { numerator, denominator };
}

export function applyTempoCurve(
  curve: TempoCurve,
  startBpm: number,
  endBpm: number,
  u: number,
): number {
  const clamped = Math.max(0, Math.min(1, u));
  switch (curve) {
    case "LINEAR":
      return startBpm + (endBpm - startBpm) * clamped;
    case "EASE_IN":
      return startBpm + (endBpm - startBpm) * (clamped * clamped);
    case "EASE_OUT": {
      const inv = 1 - clamped;
      return startBpm + (endBpm - startBpm) * (1 - inv * inv);
    }
    case "EASE_IN_OUT":
      return (
        startBpm +
        (endBpm - startBpm) *
          (3 * clamped * clamped - 2 * clamped * clamped * clamped)
      );
    case "EXPONENTIAL":
      return startBpm * Math.pow(endBpm / startBpm, clamped);
  }
}

export function compareMusicalPosition(
  barA: number,
  beatA: number,
  barB: number,
  beatB: number,
): number {
  if (barA !== barB) {
    return barA - barB;
  }
  return beatA - beatB;
}

export function beatDistance(
  startBar: number,
  startBeat: number,
  endBar: number,
  endBeat: number,
  meterChanges: MeterChangeDto[],
): number {
  if (startBar === endBar) {
    return endBeat - startBeat;
  }
  const startMeter = getMeterAtBar(startBar, meterChanges);
  let beats = startMeter.numerator + 1 - startBeat;
  for (let bar = startBar + 1; bar < endBar; bar++) {
    beats += getMeterAtBar(bar, meterChanges).numerator;
  }
  beats += endBeat - 1;
  return beats;
}

export function evaluateBpmAt(
  bar: number,
  beat: number,
  meterChanges: MeterChangeDto[],
  tempoEvents: TempoEventDto[],
): number {
  let currentBpm = 120;

  for (const event of tempoEvents) {
    const cmpStart = compareMusicalPosition(
      bar,
      beat,
      event.startBar,
      event.startBeat,
    );
    if (cmpStart < 0) {
      break;
    }

    if (event.type === "SET") {
      currentBpm = event.targetBpm;
      continue;
    }

    // RAMP
    const endBar = event.endBar ?? event.startBar;
    const endBeat = event.endBeat ?? event.startBeat;
    const cmpEnd = compareMusicalPosition(bar, beat, endBar, endBeat);

    if (cmpEnd >= 0) {
      currentBpm = event.targetBpm;
      continue;
    }

    const rampStartBpm = event.startBpm ?? currentBpm;
    const totalBeats = beatDistance(
      event.startBar,
      event.startBeat,
      endBar,
      endBeat,
      meterChanges,
    );
    const elapsedBeats = beatDistance(
      event.startBar,
      event.startBeat,
      bar,
      beat,
      meterChanges,
    );
    const u = totalBeats > 0 ? elapsedBeats / totalBeats : 1;
    return applyTempoCurve(
      event.curve ?? "LINEAR",
      rampStartBpm,
      event.targetBpm,
      u,
    );
  }

  return currentBpm;
}

function shouldPauseAfterBar(
  bar: number,
  passIndex: number,
  pauseRules: PauseRuleDto[],
): boolean {
  return pauseRules.some(
    (rule) =>
      rule.afterBar === bar &&
      (rule.onPass == null || rule.onPass === passIndex + 1),
  );
}

export function unrollPlaybackBars(
  structure: PieceStructureDto,
  startBar = 1,
): { bars: UnrolledBar[]; stoppedAfterBar?: number } {
  const repeatRules = structure.repeatRules;
  for (const rule of repeatRules) {
    if (rule.voltas && rule.voltas.length > 0) {
      throw new Error("NOT_IMPLEMENTED: Voltas are not implemented yet");
    }
  }

  if (structure.totalBars <= 0 || startBar > structure.totalBars) {
    return { bars: [] };
  }

  const pauseRules = structure.pauseRules;
  const bars: UnrolledBar[] = [];
  let stoppedAfterBar: number | undefined;

  const findOuterRepeatsInRange = (
    rangeStart: number,
    rangeEnd: number,
    excludeId?: string,
  ): RepeatRuleDto[] => {
    const candidates = repeatRules.filter(
      (r) =>
        r.id !== excludeId && r.startBar >= rangeStart && r.endBar <= rangeEnd,
    );
    return candidates
      .filter(
        (r) =>
          !candidates.some(
            (other) =>
              other.id !== r.id &&
              other.startBar <= r.startBar &&
              other.endBar >= r.endBar,
          ),
      )
      .sort((a, b) => a.startBar - b.startBar);
  };

  const emitRange = (
    fromBar: number,
    toBar: number,
    passIndex: number,
    passCount: number,
    parentRepeatId?: string,
  ): boolean => {
    const childRepeats = findOuterRepeatsInRange(
      fromBar,
      toBar,
      parentRepeatId,
    );
    let cursor = fromBar;

    for (const repeat of childRepeats) {
      for (let bar = cursor; bar < repeat.startBar; bar++) {
        bars.push({
          bar,
          passIndex,
          passCount,
          willRepeat: passIndex < passCount - 1,
        });
        if (shouldPauseAfterBar(bar, passIndex, pauseRules)) {
          stoppedAfterBar = bar;
          return true;
        }
      }

      const count = Math.max(2, repeat.repeatCount);
      for (let p = 0; p < count; p++) {
        const stopped = emitRange(
          repeat.startBar,
          repeat.endBar,
          p,
          count,
          repeat.id,
        );
        if (stopped) {
          return true;
        }
      }
      cursor = repeat.endBar + 1;
    }

    for (let bar = cursor; bar <= toBar; bar++) {
      bars.push({
        bar,
        passIndex,
        passCount,
        willRepeat: passIndex < passCount - 1,
      });
      if (shouldPauseAfterBar(bar, passIndex, pauseRules)) {
        stoppedAfterBar = bar;
        return true;
      }
    }

    return false;
  };

  // If starting mid-repeat, play to the end of enclosing repeats on their first pass
  emitRange(Math.max(1, startBar), structure.totalBars, 0, 1);

  return { bars, stoppedAfterBar };
}

function findSectionForBar(
  bar: number,
  sortedSections: SectionDto[],
): SectionDto | undefined {
  return sortedSections.find((s) => bar >= s.startBar && bar <= s.endBar);
}

export function resolveStartBar(
  structure: PieceStructureDto,
  lastPlaySectionPosition?: number | null,
): number {
  const sortedSections = [...structure.sections].sort(
    (a, b) => a.position - b.position,
  );
  if (sortedSections.length === 0) {
    return 1;
  }
  if (typeof lastPlaySectionPosition === "number") {
    const byPos = sortedSections.find(
      (s) => s.position === lastPlaySectionPosition,
    );
    if (byPos) {
      return byPos.startBar;
    }
    if (
      lastPlaySectionPosition >= 0 &&
      lastPlaySectionPosition < sortedSections.length
    ) {
      return sortedSections[lastPlaySectionPosition].startBar;
    }
  }
  return sortedSections[0].startBar;
}

export function compilePlaybackTimeline(
  structure: PieceStructureDto | undefined,
  lastPlaySectionPosition?: number | null,
  tempoMultiplier = 1,
  countIn = false,
): CompiledPlaybackTimeline {
  if (!structure || structure.totalBars <= 0) {
    return {
      playlist: [],
      beatTimings: [],
      sectionTimings: [],
      countInDurationMs: 0,
      totalDurationMs: 0,
      nextSectionPosition: undefined,
    };
  }

  const sortedSections = [...structure.sections].sort(
    (a, b) => a.position - b.position,
  );
  const startBar = resolveStartBar(structure, lastPlaySectionPosition);
  const { bars, stoppedAfterBar } = unrollPlaybackBars(structure, startBar);

  if (bars.length === 0) {
    return {
      playlist: [],
      beatTimings: [],
      sectionTimings: [],
      countInDurationMs: 0,
      totalDurationMs: 0,
      nextSectionPosition: undefined,
    };
  }

  const playlist: PlayerPlaylistItem[] = [];
  const beatTimings: CompiledBeatTiming[] = [];
  let currentOffsetMs = 0;
  let countInDurationMs = 0;

  if (countIn) {
    const firstBar = bars[0].bar;
    const meter = getMeterAtBar(firstBar, structure.meterChanges);
    const startBpm = evaluateBpmAt(
      firstBar,
      1.0,
      structure.meterChanges,
      structure.tempoEvents,
    );
    const beatDurationSec = 60 / startBpm / tempoMultiplier;
    const beatDurationMs = beatDurationSec * 1000;
    const firstSection = findSectionForBar(firstBar, sortedSections);

    for (let beatIdx = 0; beatIdx < meter.numerator; beatIdx++) {
      playlist.push({
        sound: "metronome",
        gain: beatIdx === 0 ? 2 : 0.5,
        duration: beatDurationSec,
      });
      beatTimings.push({
        offsetMs: currentOffsetMs,
        durationMs: beatDurationMs,
        bar: firstBar,
        beatIndex: beatIdx,
        numerator: meter.numerator,
        denominator: meter.denominator,
        bpm: startBpm,
        isCountIn: true,
        sectionId: firstSection?.id ?? null,
        sectionPosition: firstSection?.position ?? null,
        passIndex: 0,
        passCount: 1,
        willRepeat: false,
      });
      currentOffsetMs += beatDurationMs;
      countInDurationMs += beatDurationMs;
    }
  }

  const sectionTimings: PlayerSectionTiming[] = [];
  let activeSectionRun: {
    section: SectionDto;
    startOffsetMs: number;
    durationMs: number;
    passIndex: number;
    passCount: number;
    willRepeat: boolean;
  } | null = null;

  const flushSectionRun = () => {
    if (!activeSectionRun) return;
    sectionTimings.push({
      sectionId: activeSectionRun.section.id,
      sectionPosition: activeSectionRun.section.position,
      offsetMs: activeSectionRun.startOffsetMs - countInDurationMs,
      durationMs: activeSectionRun.durationMs,
      repeatIndex: activeSectionRun.passIndex,
      repeatCount: activeSectionRun.passCount,
      willRepeat: activeSectionRun.willRepeat,
    });
    activeSectionRun = null;
  };

  for (const unrolled of bars) {
    const meter = getMeterAtBar(unrolled.bar, structure.meterChanges);
    const section = findSectionForBar(unrolled.bar, sortedSections);
    const barStartOffsetMs = currentOffsetMs;
    let barDurationMs = 0;

    for (let beatIdx = 0; beatIdx < meter.numerator; beatIdx++) {
      // Sample BPM at the midpoint of each beat for accurate non-linear ramps
      const bpm = evaluateBpmAt(
        unrolled.bar,
        beatIdx + 1.5,
        structure.meterChanges,
        structure.tempoEvents,
      );
      const beatDurationSec = 60 / bpm / tempoMultiplier;
      const beatDurationMs = beatDurationSec * 1000;

      playlist.push({
        sound: "metronome",
        gain: beatIdx === 0 ? 2 : 0.5,
        duration: beatDurationSec,
      });
      beatTimings.push({
        offsetMs: currentOffsetMs,
        durationMs: beatDurationMs,
        bar: unrolled.bar,
        beatIndex: beatIdx,
        numerator: meter.numerator,
        denominator: meter.denominator,
        bpm,
        isCountIn: false,
        sectionId: section?.id ?? null,
        sectionPosition: section?.position ?? null,
        passIndex: unrolled.passIndex,
        passCount: unrolled.passCount,
        willRepeat: unrolled.willRepeat,
      });

      currentOffsetMs += beatDurationMs;
      barDurationMs += beatDurationMs;
    }

    if (section) {
      const sameRun =
        activeSectionRun?.section.id === section.id &&
        activeSectionRun.passIndex === unrolled.passIndex &&
        unrolled.bar > section.startBar;
      if (sameRun && activeSectionRun) {
        activeSectionRun.durationMs += barDurationMs;
      } else {
        flushSectionRun();
        activeSectionRun = {
          section,
          startOffsetMs: barStartOffsetMs,
          durationMs: barDurationMs,
          passIndex: unrolled.passIndex,
          passCount: unrolled.passCount,
          willRepeat: unrolled.willRepeat,
        };
      }
    } else {
      flushSectionRun();
    }
  }
  flushSectionRun();

  let nextSectionPosition: number | undefined;
  if (stoppedAfterBar !== undefined) {
    const nextSection = sortedSections.find(
      (s) => s.startBar > stoppedAfterBar,
    );
    nextSectionPosition = nextSection?.position;
  }

  return {
    playlist,
    beatTimings,
    sectionTimings,
    countInDurationMs,
    totalDurationMs: currentOffsetMs - countInDurationMs,
    nextSectionPosition,
  };
}

export function createRampPreviewPlaylist(
  structure: PieceStructureDto,
  ramp: TempoEventDto,
  tempoMultiplier = 1,
): PlayerPlaylistItem[] {
  const startBar = ramp.startBar;
  const endBar = Math.min(structure.totalBars, (ramp.endBar ?? startBar) + 1);
  const playlist: PlayerPlaylistItem[] = [];

  // 1-bar count-in at ramp start BPM
  const startMeter = getMeterAtBar(startBar, structure.meterChanges);
  const initialBpm = evaluateBpmAt(
    startBar,
    1.0,
    structure.meterChanges,
    structure.tempoEvents,
  );
  const countInBeatSec = 60 / initialBpm / tempoMultiplier;
  for (let b = 0; b < startMeter.numerator; b++) {
    playlist.push({
      sound: "metronome",
      gain: b === 0 ? 2 : 0.5,
      duration: countInBeatSec,
    });
  }

  for (let bar = startBar; bar <= endBar; bar++) {
    const meter = getMeterAtBar(bar, structure.meterChanges);
    for (let b = 0; b < meter.numerator; b++) {
      const bpm = evaluateBpmAt(
        bar,
        b + 1.5,
        structure.meterChanges,
        structure.tempoEvents,
      );
      playlist.push({
        sound: "metronome",
        gain: b === 0 ? 2 : 0.5,
        duration: 60 / bpm / tempoMultiplier,
      });
    }
  }

  return playlist;
}
