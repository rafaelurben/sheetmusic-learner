/*
 * (C) 2026. - Rafael Urben
 */

import type {
  BpmDisplayUnit,
  MeterChangeDto,
  PauseRuleDto,
  PieceStructureDto,
  RepeatRuleDto,
  SectionDto,
  TempoCurve,
  TempoEventDto,
  VoltaDto,
} from "@/api/generated/openapi";
import type { PlayerPlaylistItem } from "@/interfaces/player/playerPlaylistItem.ts";
import type { PlayerSectionTiming } from "@/interfaces/player/playerSectionTiming.ts";
import type { SoundName } from "@/interfaces/player/soundName.ts";
import {
  type BeatLevel,
  getBeatLevelAt,
  resolveBeatPattern,
} from "@/service/meterUtils.ts";

export interface MeterInfo {
  numerator: number;
  denominator: number;
  beatPattern: string;
  bpmDisplayUnit: BpmDisplayUnit | null;
}

export interface ActiveRepeatFrame {
  id: string;
  startBar: number;
  endBar: number;
  passIndex: number;
  passCount: number;
}

export interface UnrolledBar {
  bar: number;
  passIndex: number;
  passCount: number;
  willRepeat: boolean;
  activeRepeats: ActiveRepeatFrame[];
}

export interface CompiledBeatTiming {
  offsetMs: number;
  durationMs: number;
  bar: number;
  beatIndex: number; // 0-indexed within bar
  numerator: number;
  denominator: number;
  beatPattern: string;
  bpmDisplayUnit: BpmDisplayUnit | null;
  beatLevel: BeatLevel;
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
  nextBar?: number;
}

export function getMeterAtBar(
  bar: number,
  meterChanges: MeterChangeDto[],
): MeterInfo {
  let numerator = 4;
  let denominator = 4;
  let rawBeatPattern: string | null | undefined;
  let bpmDisplayUnit: BpmDisplayUnit | null = null;
  for (const mc of meterChanges) {
    if (mc.startBar <= bar) {
      numerator = mc.numerator;
      denominator = mc.denominator;
      rawBeatPattern = mc.beatPattern;
      bpmDisplayUnit = mc.bpmDisplayUnit ?? null;
    } else {
      break;
    }
  }
  return {
    numerator,
    denominator,
    beatPattern: resolveBeatPattern(numerator, rawBeatPattern),
    bpmDisplayUnit,
  };
}

function getBeatAudio(level: BeatLevel): {
  sound: SoundName | null;
  gain: number;
} {
  switch (level) {
    case "B":
      return { sound: "metronomeHigh", gain: 1 };
    case "X":
      return { sound: "metronomeLow", gain: 1 };
    case "x":
      return { sound: "metronomeLow", gain: 0.5 };
    case "-":
      return { sound: null, gain: 0 };
  }
}

function getCountInAudio(
  level: BeatLevel,
  beatIdx: number,
  allSilent: boolean,
): { sound: SoundName | null; gain: number } {
  if (allSilent) {
    return beatIdx === 0
      ? { sound: "metronome", gain: 2 }
      : { sound: null, gain: 0 };
  }
  switch (level) {
    case "B":
      return { sound: "metronome", gain: 2 };
    case "X":
      return { sound: "metronome", gain: 1 };
    case "x":
      return { sound: "metronome", gain: 0.5 };
    case "-":
      return { sound: null, gain: 0 };
  }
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

function shouldPlayBarOnPass(
  bar: number,
  passNumber: number,
  voltas?: VoltaDto[],
): boolean {
  if (!voltas || voltas.length === 0) {
    return true;
  }
  const matchingVolta = voltas.find(
    (v) => bar >= v.startBar && bar <= v.endBar,
  );
  if (!matchingVolta) {
    return true;
  }
  return matchingVolta.passes.includes(passNumber);
}

export function unrollPlaybackBars(
  structure: PieceStructureDto,
  startBar = 1,
): { bars: UnrolledBar[]; stoppedAfterBar?: number } {
  const repeatRules = structure.repeatRules;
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
    activeVoltas?: VoltaDto[],
    parentRepeatId?: string,
    activeRepeats: ActiveRepeatFrame[] = [],
  ): boolean => {
    const passNumber = passIndex + 1;
    const childRepeats = findOuterRepeatsInRange(
      fromBar,
      toBar,
      parentRepeatId,
    );
    let cursor = fromBar;

    for (const repeat of childRepeats) {
      for (let bar = cursor; bar < repeat.startBar; bar++) {
        if (!shouldPlayBarOnPass(bar, passNumber, activeVoltas)) {
          continue;
        }
        bars.push({
          bar,
          passIndex,
          passCount,
          willRepeat: passIndex < passCount - 1,
          activeRepeats,
        });
        if (shouldPauseAfterBar(bar, passIndex, pauseRules)) {
          stoppedAfterBar = bar;
          return true;
        }
      }

      if (shouldPlayBarOnPass(repeat.startBar, passNumber, activeVoltas)) {
        const count = Math.max(2, repeat.repeatCount);
        for (let p = 0; p < count; p++) {
          const nextRepeats: ActiveRepeatFrame[] = [
            ...activeRepeats,
            {
              id: repeat.id,
              startBar: repeat.startBar,
              endBar: repeat.endBar,
              passIndex: p,
              passCount: count,
            },
          ];
          const stopped = emitRange(
            repeat.startBar,
            repeat.endBar,
            p,
            count,
            repeat.voltas,
            repeat.id,
            nextRepeats,
          );
          if (stopped) {
            return true;
          }
        }
      }
      cursor = repeat.endBar + 1;
    }

    for (let bar = cursor; bar <= toBar; bar++) {
      if (!shouldPlayBarOnPass(bar, passNumber, activeVoltas)) {
        continue;
      }
      bars.push({
        bar,
        passIndex,
        passCount,
        willRepeat: passIndex < passCount - 1,
        activeRepeats,
      });
      if (shouldPauseAfterBar(bar, passIndex, pauseRules)) {
        stoppedAfterBar = bar;
        return true;
      }
    }

    return false;
  };

  const clampedStart = Math.max(1, startBar);

  // If starting mid-repeat (e.g. inside a 2nd ending volta), start on the matching pass
  const enclosingRepeats = repeatRules
    .filter((r) => r.startBar < clampedStart && clampedStart <= r.endBar)
    .sort((a, b) => a.startBar - b.startBar || b.endBar - a.endBar);

  if (enclosingRepeats.length > 0) {
    const outer = enclosingRepeats[0];
    const matchingVolta = outer.voltas?.find(
      (v) => clampedStart >= v.startBar && clampedStart <= v.endBar,
    );
    const initialPassIndex =
      matchingVolta && matchingVolta.passes.length > 0
        ? Math.max(0, Math.min(...matchingVolta.passes) - 1)
        : 0;
    const count = Math.max(2, outer.repeatCount);

    let stopped = emitRange(
      clampedStart,
      outer.endBar,
      initialPassIndex,
      count,
      outer.voltas,
      outer.id,
      [
        {
          id: outer.id,
          startBar: outer.startBar,
          endBar: outer.endBar,
          passIndex: initialPassIndex,
          passCount: count,
        },
      ],
    );
    for (let p = initialPassIndex + 1; p < count && !stopped; p++) {
      stopped = emitRange(
        outer.startBar,
        outer.endBar,
        p,
        count,
        outer.voltas,
        outer.id,
        [
          {
            id: outer.id,
            startBar: outer.startBar,
            endBar: outer.endBar,
            passIndex: p,
            passCount: count,
          },
        ],
      );
    }
    if (!stopped && outer.endBar < structure.totalBars) {
      emitRange(outer.endBar + 1, structure.totalBars, 0, 1);
    }
  } else {
    emitRange(clampedStart, structure.totalBars, 0, 1);
  }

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
  lastPlayBar?: number | null,
): number {
  if (structure.totalBars <= 0) {
    return 1;
  }
  if (typeof lastPlayBar === "number" && lastPlayBar >= 1) {
    return Math.min(structure.totalBars, Math.floor(lastPlayBar));
  }
  return 1;
}

export function compilePlaybackTimeline(
  structure: PieceStructureDto | undefined,
  lastPlayBar?: number | null,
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
      nextBar: undefined,
    };
  }

  const sortedSections = [...structure.sections].sort(
    (a, b) => a.position - b.position,
  );
  const startBar = resolveStartBar(structure, lastPlayBar);
  const { bars, stoppedAfterBar } = unrollPlaybackBars(structure, startBar);

  if (bars.length === 0) {
    return {
      playlist: [],
      beatTimings: [],
      sectionTimings: [],
      countInDurationMs: 0,
      totalDurationMs: 0,
      nextBar: undefined,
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

    const allSilent = !/[BXx]/.test(meter.beatPattern);

    for (let beatIdx = 0; beatIdx < meter.numerator; beatIdx++) {
      const beatLevel = getBeatLevelAt(meter.beatPattern, beatIdx);
      const { sound, gain } = getCountInAudio(beatLevel, beatIdx, allSilent);
      playlist.push({
        sound,
        gain,
        duration: beatDurationSec,
      });
      beatTimings.push({
        offsetMs: currentOffsetMs,
        durationMs: beatDurationMs,
        bar: firstBar,
        beatIndex: beatIdx,
        numerator: meter.numerator,
        denominator: meter.denominator,
        beatPattern: meter.beatPattern,
        bpmDisplayUnit: meter.bpmDisplayUnit,
        beatLevel,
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
    wholeRepeatKey: string;
    passIndex: number;
    passCount: number;
    willRepeat: boolean;
  } | null = null;

  const flushSectionRun = () => {
    if (!activeSectionRun) return;
    sectionTimings.push({
      sectionId: activeSectionRun.section.id,
      sectionPosition: activeSectionRun.section.position,
      nextSectionId: null,
      nextSectionPosition: null,
      offsetMs: activeSectionRun.startOffsetMs - countInDurationMs,
      durationMs: activeSectionRun.durationMs,
      repeatIndex: activeSectionRun.passIndex,
      repeatCount: activeSectionRun.passCount,
      willRepeat: activeSectionRun.willRepeat,
      willPauseAfter: false,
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
      const beatLevel = getBeatLevelAt(meter.beatPattern, beatIdx);
      const { sound, gain } = getBeatAudio(beatLevel);

      playlist.push({
        sound,
        gain,
        duration: beatDurationSec,
      });
      beatTimings.push({
        offsetMs: currentOffsetMs,
        durationMs: beatDurationMs,
        bar: unrolled.bar,
        beatIndex: beatIdx,
        numerator: meter.numerator,
        denominator: meter.denominator,
        beatPattern: meter.beatPattern,
        bpmDisplayUnit: meter.bpmDisplayUnit,
        beatLevel,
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
      const wholeSectionRepeats = unrolled.activeRepeats.filter(
        (r) => r.startBar <= section.startBar && r.endBar >= section.endBar,
      );
      const innermostWholeRepeat = wholeSectionRepeats.at(-1);
      const wholeRepeatKey = wholeSectionRepeats
        .map((r) => `${r.id}:${String(r.passIndex)}`)
        .join("|");
      const wholePassIndex = innermostWholeRepeat?.passIndex ?? 0;
      const wholePassCount = innermostWholeRepeat?.passCount ?? 1;
      const wholeWillRepeat = wholeSectionRepeats.some(
        (r) => r.passIndex < r.passCount - 1,
      );

      const sameRun =
        activeSectionRun?.section.id === section.id &&
        activeSectionRun.wholeRepeatKey === wholeRepeatKey;
      if (sameRun && activeSectionRun) {
        activeSectionRun.durationMs += barDurationMs;
      } else {
        flushSectionRun();
        activeSectionRun = {
          section,
          startOffsetMs: barStartOffsetMs,
          durationMs: barDurationMs,
          wholeRepeatKey,
          passIndex: wholePassIndex,
          passCount: wholePassCount,
          willRepeat: wholeWillRepeat,
        };
      }
    } else {
      flushSectionRun();
    }
  }
  flushSectionRun();

  const nextBar =
    stoppedAfterBar !== undefined && stoppedAfterBar < structure.totalBars
      ? stoppedAfterBar + 1
      : undefined;

  const findNextDistinctSectionAfterPause = (
    currentSectionId: string,
  ): SectionDto | undefined => {
    if (nextBar === undefined) {
      return undefined;
    }
    const postPause = unrollPlaybackBars(structure, nextBar);
    for (const postBar of postPause.bars) {
      const candidate = findSectionForBar(postBar.bar, sortedSections);
      if (candidate && candidate.id !== currentSectionId) {
        return candidate;
      }
    }
    return sortedSections.find(
      (s) => s.startBar >= nextBar && s.id !== currentSectionId,
    );
  };

  for (let i = 0; i < sectionTimings.length; i++) {
    const current = sectionTimings[i];
    const nextDistinct = sectionTimings
      .slice(i + 1)
      .find((candidate) => candidate.sectionId !== current.sectionId);

    if (nextDistinct) {
      current.nextSectionId = nextDistinct.sectionId;
      current.nextSectionPosition = nextDistinct.sectionPosition;
    } else if (stoppedAfterBar !== undefined) {
      const postPauseSection = findNextDistinctSectionAfterPause(
        current.sectionId,
      );
      if (postPauseSection) {
        current.nextSectionId = postPauseSection.id;
        current.nextSectionPosition = postPauseSection.position;
      }
    }
  }

  if (stoppedAfterBar !== undefined && sectionTimings.length > 0) {
    const stoppedSection = findSectionForBar(stoppedAfterBar, sortedSections);
    const lastTiming = sectionTimings[sectionTimings.length - 1];
    if (!stoppedSection || stoppedSection.id === lastTiming.sectionId) {
      lastTiming.willPauseAfter = true;
    }
  }

  return {
    playlist,
    beatTimings,
    sectionTimings,
    countInDurationMs,
    totalDurationMs: currentOffsetMs - countInDurationMs,
    nextBar,
  };
}

export interface SectionLookahead {
  currentSectionId: string | null;
  nextSectionId: string | null;
  willRepeat: boolean;
  willPauseAfter: boolean;
}

export function resolveSectionLookahead(
  structure: PieceStructureDto | undefined,
  currentBar: number,
): SectionLookahead {
  if (!structure || structure.totalBars <= 0) {
    return {
      currentSectionId: null,
      nextSectionId: null,
      willRepeat: false,
      willPauseAfter: false,
    };
  }

  const compiled = compilePlaybackTimeline(structure, currentBar, 1, false);
  const sortedSections = [...structure.sections].sort(
    (a, b) => a.position - b.position,
  );
  const currentSection = findSectionForBar(
    resolveStartBar(structure, currentBar),
    sortedSections,
  );

  if (!currentSection) {
    return {
      currentSectionId: null,
      nextSectionId: null,
      willRepeat: false,
      willPauseAfter: false,
    };
  }

  const firstTiming = compiled.sectionTimings.at(0);
  if (firstTiming?.sectionId === currentSection.id) {
    return {
      currentSectionId: currentSection.id,
      nextSectionId: firstTiming.nextSectionId,
      willRepeat: firstTiming.willRepeat,
      willPauseAfter: firstTiming.willPauseAfter,
    };
  }

  const nextPositional = sortedSections.find(
    (s) => s.position > currentSection.position && s.id !== currentSection.id,
  );
  return {
    currentSectionId: currentSection.id,
    nextSectionId: nextPositional?.id ?? null,
    willRepeat: false,
    willPauseAfter: false,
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
  const countInAllSilent = !/[BXx]/.test(startMeter.beatPattern);
  for (let b = 0; b < startMeter.numerator; b++) {
    const level = getBeatLevelAt(startMeter.beatPattern, b);
    const { sound, gain } = getCountInAudio(level, b, countInAllSilent);
    playlist.push({
      sound,
      gain,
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
      const level = getBeatLevelAt(meter.beatPattern, b);
      const { sound, gain } = getBeatAudio(level);
      playlist.push({
        sound,
        gain,
        duration: 60 / bpm / tempoMultiplier,
      });
    }
  }

  return playlist;
}
