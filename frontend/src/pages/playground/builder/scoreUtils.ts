/*
 * (C) 2026. - Rafael Urben
 */

import type {
  MeterChangeDto,
  PieceStructureDto,
} from "@/api/generated/openapi";
import { getMeterAtBar } from "@/service/metronomeUtils.ts";
import {
  addFrac,
  barDurationFraction,
  cmpFrac,
  decomposeFractionToRests,
  durationToFraction,
  eqFrac,
  frac,
  gtFrac,
  gteFrac,
  ltFrac,
  lteFrac,
  subFrac,
  ZERO_FRAC,
  type Fraction,
} from "./fraction.ts";
import type {
  BaseDuration,
  BeamingGroup,
  BeamSegment,
  BeamStub,
  CountedRuf,
  Hand,
  NoteOrnament,
  PositionedEvent,
  ScoreBar,
  ScoreEvent,
  UncountedRuf,
} from "./types.ts";

export function createEventId(): string {
  return crypto.randomUUID();
}

export function createRestEventsForFraction(
  remaining: Fraction,
): ScoreEvent[] | null {
  const decomposed = decomposeFractionToRests(remaining);
  if (!decomposed) {
    return null;
  }
  return decomposed.map((item) => ({
    id: createEventId(),
    type: "rest",
    duration: item.duration,
    dotted: item.dotted || undefined,
  }));
}

export function createEmptyBar(
  barNumber: number,
  numerator: number,
  denominator: number,
): ScoreBar {
  const barDur = barDurationFraction(numerator, denominator);
  const beatDur = frac(1, denominator);
  const events: ScoreEvent[] = [];

  // Fill beat-by-beat when denominator is a standard duration for clean readability
  const isStandardDen =
    denominator === 1 ||
    denominator === 2 ||
    denominator === 4 ||
    denominator === 8 ||
    denominator === 16 ||
    denominator === 32 ||
    denominator === 64;

  if (isStandardDen) {
    const restDur = denominator;
    for (let i = 0; i < numerator; i++) {
      events.push({
        id: createEventId(),
        type: "rest",
        duration: restDur,
      });
    }
    return { barNumber, events };
  }

  const fallback = createRestEventsForFraction(barDur) ?? [
    {
      id: createEventId(),
      type: "rest",
      duration: beatDur.den <= 32 ? (beatDur.den as BaseDuration) : 4,
    },
  ];
  return { barNumber, events: fallback };
}

export function getPositionedEvents(bar: ScoreBar): PositionedEvent[] {
  let cursor = ZERO_FRAC;
  return bar.events.map((event, index) => {
    const duration = durationToFraction(event.duration, event.dotted);
    const offset = cursor;
    const endOffset = addFrac(cursor, duration);
    cursor = endOffset;
    return { event, index, offset, duration, endOffset };
  });
}

export function getBarTotalDuration(bar: ScoreBar): Fraction {
  return bar.events.reduce(
    (sum, ev) => addFrac(sum, durationToFraction(ev.duration, ev.dotted)),
    ZERO_FRAC,
  );
}

/**
 * Normalizes consecutive rests within a bar into clean rest values without changing
 * any note positions.
 */
export function normalizeAdjacentRests(events: ScoreEvent[]): ScoreEvent[] {
  const out: ScoreEvent[] = [];
  let pendingRest = ZERO_FRAC;

  const flushRests = () => {
    if (gtFrac(pendingRest, ZERO_FRAC)) {
      const decomposed = createRestEventsForFraction(pendingRest);
      if (decomposed) {
        out.push(...decomposed);
      }
      pendingRest = ZERO_FRAC;
    }
  };

  for (const ev of events) {
    if (ev.type === "rest") {
      pendingRest = addFrac(
        pendingRest,
        durationToFraction(ev.duration, ev.dotted),
      );
    } else {
      flushRests();
      out.push(ev);
    }
  }
  flushRests();
  return out;
}

export type PlaceEventResult =
  | { ok: true; bar: ScoreBar; insertedEventId: string }
  | { ok: false; reason: "overflow" | "invalid_gap" };

export interface NewEventInput {
  id?: string;
  type: "note" | "rest";
  duration: BaseDuration;
  dotted?: boolean;
  hand?: Hand;
  ornament?: NoteOrnament;
  uncountedRufBefore?: UncountedRuf;
  countedRufToNext?: CountedRuf;
}

/**
 * Inserts or replaces an event at `offset` in `bar`.
 * Overflowing the bar's time signature is strictly rejected.
 */
export function placeEventInBar(
  bar: ScoreBar,
  numerator: number,
  denominator: number,
  offset: Fraction,
  input: NewEventInput,
): PlaceEventResult {
  const barDur = barDurationFraction(numerator, denominator);
  const newDur = durationToFraction(input.duration, input.dotted);
  const newEnd = addFrac(offset, newDur);

  if (ltFrac(offset, ZERO_FRAC) || gtFrac(newEnd, barDur)) {
    return { ok: false, reason: "overflow" };
  }

  const positioned = getPositionedEvents(bar);
  const beforeEvents: ScoreEvent[] = [];
  const afterEvents: ScoreEvent[] = [];

  let beforeEnd = ZERO_FRAC;
  let afterStart: Fraction | null = null;

  for (const item of positioned) {
    if (lteFrac(item.endOffset, offset)) {
      beforeEvents.push(item.event);
      beforeEnd = item.endOffset;
    } else if (gteFrac(item.offset, newEnd)) {
      afterStart ??= item.offset;
      afterEvents.push(item.event);
    }
  }

  const leadingGap = subFrac(offset, beforeEnd);
  const leadingRests = createRestEventsForFraction(leadingGap);
  if (!leadingRests) {
    return { ok: false, reason: "invalid_gap" };
  }

  const trailingTarget = afterStart ?? barDur;
  const trailingGap = subFrac(trailingTarget, newEnd);
  const trailingRests = createRestEventsForFraction(trailingGap);
  if (!trailingRests) {
    return { ok: false, reason: "invalid_gap" };
  }

  const insertedEvent: ScoreEvent =
    input.type === "note"
      ? {
          id: input.id ?? createEventId(),
          type: "note",
          duration: input.duration,
          dotted: input.dotted ? true : undefined,
          hand: input.hand ?? "right",
          ornament: input.ornament,
          uncountedRufBefore: input.uncountedRufBefore,
          countedRufToNext: input.countedRufToNext,
        }
      : {
          id: input.id ?? createEventId(),
          type: "rest",
          duration: input.duration,
          dotted: input.dotted ? true : undefined,
        };

  const merged = normalizeAdjacentRests([
    ...beforeEvents,
    ...leadingRests,
    insertedEvent,
    ...trailingRests,
    ...afterEvents,
  ]);

  return {
    ok: true,
    bar: { ...bar, events: merged },
    insertedEventId: insertedEvent.id,
  };
}

export function deleteEventInBar(bar: ScoreBar, eventId: string): ScoreBar {
  const events = bar.events.map((ev): ScoreEvent => {
    if (ev.id !== eventId) {
      return ev;
    }
    return {
      id: createEventId(),
      type: "rest",
      duration: ev.duration,
      dotted: ev.dotted,
    };
  });
  return {
    ...bar,
    events: normalizeAdjacentRests(events),
  };
}

export interface UpdateEventPatch {
  duration?: BaseDuration;
  dotted?: boolean;
  hand?: Hand;
  ornament?: NoteOrnament | null;
  uncountedRufBefore?: UncountedRuf | null;
  countedRufToNext?: CountedRuf | null;
}

export function updateEventInBar(
  bar: ScoreBar,
  numerator: number,
  denominator: number,
  eventId: string,
  patch: UpdateEventPatch,
): PlaceEventResult {
  const positioned = getPositionedEvents(bar);
  const found = positioned.find((p) => p.event.id === eventId);
  if (!found) {
    return { ok: true, bar, insertedEventId: eventId };
  }

  const nextDuration = patch.duration ?? found.event.duration;
  const nextDotted = patch.dotted ?? Boolean(found.event.dotted);
  const durationChanged =
    nextDuration !== found.event.duration ||
    nextDotted !== Boolean(found.event.dotted);

  const nextEvent: NewEventInput = {
    id: found.event.id,
    type: found.event.type,
    duration: nextDuration,
    dotted: nextDotted,
    hand: patch.hand ?? found.event.hand,
    ornament:
      patch.ornament === null
        ? undefined
        : (patch.ornament ?? found.event.ornament),
    uncountedRufBefore:
      patch.uncountedRufBefore === null
        ? undefined
        : (patch.uncountedRufBefore ?? found.event.uncountedRufBefore),
    countedRufToNext:
      patch.countedRufToNext === null
        ? undefined
        : (patch.countedRufToNext ?? found.event.countedRufToNext),
  };

  if (durationChanged) {
    return placeEventInBar(
      bar,
      numerator,
      denominator,
      found.offset,
      nextEvent,
    );
  }

  const updatedEvents = bar.events.map((ev) =>
    ev.id === eventId
      ? {
          ...ev,
          hand: ev.type === "note" ? nextEvent.hand : undefined,
          ornament: ev.type === "note" ? nextEvent.ornament : undefined,
          uncountedRufBefore:
            ev.type === "note" ? nextEvent.uncountedRufBefore : undefined,
          countedRufToNext:
            ev.type === "note" ? nextEvent.countedRufToNext : undefined,
        }
      : ev,
  );

  return {
    ok: true,
    bar: { ...bar, events: updatedEvents },
    insertedEventId: eventId,
  };
}

/**
 * Ensures bar count and every bar's duration matches `structure.totalBars` and `structure.meterChanges`.
 */
export function reconcileBarsWithStructure(
  bars: ScoreBar[],
  structure: PieceStructureDto,
): ScoreBar[] {
  const result: ScoreBar[] = [];
  for (let barNum = 1; barNum <= structure.totalBars; barNum++) {
    const meter = getMeterAtBar(barNum, structure.meterChanges);
    const barDur = barDurationFraction(meter.numerator, meter.denominator);
    const existing = bars.find((b) => b.barNumber === barNum);

    if (!existing) {
      result.push(createEmptyBar(barNum, meter.numerator, meter.denominator));
      continue;
    }

    const total = getBarTotalDuration(existing);
    if (eqFrac(total, barDur)) {
      result.push(existing);
      continue;
    }

    if (ltFrac(total, barDur)) {
      const diff = subFrac(barDur, total);
      const padding = createRestEventsForFraction(diff) ?? [];
      result.push({
        barNumber: barNum,
        events: normalizeAdjacentRests([...existing.events, ...padding]),
      });
      continue;
    }

    // Meter shrank: keep events that fit within barDur, fill any remainder with rests
    const kept: ScoreEvent[] = [];
    let cursor = ZERO_FRAC;
    for (const ev of existing.events) {
      const dur = durationToFraction(ev.duration, ev.dotted);
      const nextCursor = addFrac(cursor, dur);
      if (lteFrac(nextCursor, barDur)) {
        kept.push(ev);
        cursor = nextCursor;
      } else {
        break;
      }
    }
    const remainder = subFrac(barDur, cursor);
    const padding = createRestEventsForFraction(remainder) ?? [];
    result.push({
      barNumber: barNum,
      events: normalizeAdjacentRests([...kept, ...padding]),
    });
  }
  return result;
}

export interface NextCountedNoteRef {
  barNumber: number;
  eventIndex: number;
  event: ScoreEvent;
}

/**
 * Finds the immediately following counted note for a counted-start Ruf.
 * Supports crossing barlines (e.g. last note of bar k -> first note of bar k+1).
 * A Ruf cannot jump across rests; it must land on the immediately following counted note.
 */
export function findNextCountedNote(
  bars: ScoreBar[],
  barNumber: number,
  eventIndex: number,
): NextCountedNoteRef | null {
  const currentBarIdx = bars.findIndex((b) => b.barNumber === barNumber);
  if (currentBarIdx < 0) return null;

  const currentBar = bars[currentBarIdx];
  if (eventIndex + 1 < currentBar.events.length) {
    const nextEv = currentBar.events[eventIndex + 1];
    return nextEv.type === "note"
      ? { barNumber, eventIndex: eventIndex + 1, event: nextEv }
      : null;
  }

  // Cross-bar check: first event of the next bar
  if (currentBarIdx + 1 < bars.length) {
    const nextBar = bars[currentBarIdx + 1];
    const firstEv = nextBar.events.at(0);
    if (firstEv?.type === "note") {
      return {
        barNumber: nextBar.barNumber,
        eventIndex: 0,
        event: firstEv,
      };
    }
  }

  return null;
}

function getBeamCount(duration: BaseDuration): 0 | 1 | 2 | 3 | 4 {
  switch (duration) {
    case 8:
      return 1;
    case 16:
      return 2;
    case 32:
      return 3;
    case 64:
      return 4;
    default:
      return 0;
  }
}

/**
 * Beat package size according to Klakom Merkblatt 2020 Anhang Abb. 2:
 * - Compound meters (6/8, 9/8, 12/8): dotted-quarter packages (3/8)
 * - Simple meters (2/4, 3/4, 4/4, etc.): quarter-note packages (1/4) or beat unit
 */
export function getBeamPackageFraction(
  numerator: number,
  denominator: number,
): Fraction {
  if (denominator === 8 && numerator >= 6 && numerator % 3 === 0) {
    return frac(3, 8);
  }
  if (denominator === 2) {
    return frac(1, 2);
  }
  if (denominator === 4) {
    return frac(1, 4);
  }
  return frac(1, denominator);
}

function getPackageIndex(offset: Fraction, packageSize: Fraction): number {
  return Math.floor(
    (offset.num * packageSize.den) / (offset.den * packageSize.num),
  );
}

/**
 * Computes automatic Zündstoff beaming groups (Notenpakete) for a bar,
 * including Klakom Anhang Abb. 4 (separating 32nd-note subdivisions with a single 8th beam).
 */
export function computeBeamingGroups(
  positioned: PositionedEvent[],
  numerator: number,
  denominator: number,
): BeamingGroup[] {
  const packageSize = getBeamPackageFraction(numerator, denominator);
  const groups: BeamingGroup[] = [];
  let current: PositionedEvent[] = [];
  let currentPkg = -1;

  const flush = () => {
    if (current.length >= 2) {
      groups.push(buildBeamingGroup(current));
    }
    current = [];
    currentPkg = -1;
  };

  for (const item of positioned) {
    const beams =
      item.event.type === "note" ? getBeamCount(item.event.duration) : 0;
    if (beams === 0) {
      flush();
      continue;
    }

    const pkg = getPackageIndex(item.offset, packageSize);
    if (current.length === 0) {
      current.push(item);
      currentPkg = pkg;
    } else if (pkg === currentPkg) {
      current.push(item);
    } else {
      flush();
      current.push(item);
      currentPkg = pkg;
    }
  }
  flush();

  return groups;
}

function buildBeamingGroup(items: PositionedEvent[]): BeamingGroup {
  const eventIndices = items.map((it) => it.index);
  const beamCounts = items.map((it) => getBeamCount(it.event.duration));
  const segments: BeamSegment[] = [];
  const stubs: BeamStub[] = [];

  // Level 1 (8th beam) spans the entire package
  segments.push({
    fromIndex: eventIndices[0],
    toIndex: eventIndices[eventIndices.length - 1],
    beamLevel: 1,
  });

  // Klakom Anhang Abb. 4: if a group mixes 32nds/64ths with 16ths/8ths, break secondary beams
  // at 8th-subdivision boundaries so fast subdivisions are visually separated by a single 8th beam.
  const has32ndOrFaster = beamCounts.some((c) => c >= 3);
  const eighthSubdivision = frac(1, 8);

  const canConnectAtLevel = (posIdx: number, level: 2 | 3 | 4): boolean => {
    if (beamCounts[posIdx] < level || beamCounts[posIdx + 1] < level) {
      return false;
    }
    if (has32ndOrFaster && level === 2) {
      const subA = getPackageIndex(items[posIdx].offset, eighthSubdivision);
      const subB = getPackageIndex(items[posIdx + 1].offset, eighthSubdivision);
      if (subA !== subB) {
        return false;
      }
    }
    return true;
  };

  for (const level of [2, 3, 4] as const) {
    let runStart: number | null = null;
    for (let i = 0; i < items.length; i++) {
      const hasLevel = beamCounts[i] >= level;
      if (!hasLevel) {
        if (runStart !== null) {
          finalizeLevelRun(items, runStart, i - 1, level, segments, stubs);
          runStart = null;
        }
        continue;
      }

      runStart ??= i;

      const connectsNext = i + 1 < items.length && canConnectAtLevel(i, level);
      if (!connectsNext) {
        finalizeLevelRun(items, runStart, i, level, segments, stubs);
        runStart = null;
      }
    }
  }

  return { eventIndices, segments, stubs };
}

function finalizeLevelRun(
  items: PositionedEvent[],
  startIdx: number,
  endIdx: number,
  level: 2 | 3 | 4,
  segments: BeamSegment[],
  stubs: BeamStub[],
): void {
  if (endIdx > startIdx) {
    segments.push({
      fromIndex: items[startIdx].index,
      toIndex: items[endIdx].index,
      beamLevel: level,
    });
  } else {
    // Single isolated note needing a partial beam stub
    const direction: "left" | "right" =
      startIdx === 0
        ? "right"
        : startIdx === items.length - 1
          ? "left"
          : cmpFrac(
                subFrac(items[startIdx].offset, items[startIdx - 1].offset),
                subFrac(items[startIdx + 1].offset, items[startIdx].offset),
              ) <= 0
            ? "left"
            : "right";
    stubs.push({
      eventIndex: items[startIdx].index,
      direction,
      beamLevel: level,
    });
  }
}

/**
 * Returns grid snap offsets within a bar for the given grid subdivision denominator (e.g. 4, 8, 16, 32).
 */
export function getBarGridOffsets(
  numerator: number,
  denominator: number,
  gridSubdivision: BaseDuration,
): Fraction[] {
  const barDur = barDurationFraction(numerator, denominator);
  const step = frac(1, gridSubdivision);
  const offsets: Fraction[] = [];
  let cursor = ZERO_FRAC;
  while (ltFrac(cursor, barDur)) {
    offsets.push(cursor);
    cursor = addFrac(cursor, step);
  }
  return offsets;
}

export function getMeterChangeAtBarStart(
  barNumber: number,
  meterChanges: MeterChangeDto[],
): MeterChangeDto | undefined {
  return meterChanges.find((mc) => mc.startBar === barNumber);
}

export type GebundenerRufMode = "single-einschlag" | "double-einschlag";

/**
 * Determines whether a gebundener Ruf starts with a single Einschlag (not part of the tremolo)
 * or a double Einschlag (already part of the tremolo) based on sticking physics:
 * - (N - 1) % 4 === 0 (5er, 9er, ...): opposite hands -> single Einschlag; same hand -> double Einschlag
 * - (N - 1) % 4 === 2 (7er, 11er, ...): same hand -> single Einschlag; opposite hands -> double Einschlag
 */
export function getGebundenerRufMode(
  strokeCount: number,
  startHand: Hand,
  endHand: Hand,
): GebundenerRufMode {
  const mod4 = (strokeCount - 1) % 4;
  const sameHand = startHand === endHand;
  if ((mod4 === 0 && !sameHand) || (mod4 === 2 && sameHand)) {
    return "single-einschlag";
  }
  return "double-einschlag";
}

export interface RufTremoloGlyph {
  strokes: number;
  duration: BaseDuration;
  dotted: boolean;
  slashes: 1 | 2 | 3;
  hand: Hand;
}

const TREMOLO_GLYPH_UNITS: readonly {
  strokes: number;
  duration: BaseDuration;
  dotted: boolean;
  slashes: 1 | 2 | 3;
}[] = [
  { strokes: 32, duration: 1, dotted: false, slashes: 3 },
  { strokes: 24, duration: 2, dotted: true, slashes: 3 },
  { strokes: 16, duration: 2, dotted: false, slashes: 3 },
  { strokes: 12, duration: 4, dotted: true, slashes: 3 },
  { strokes: 8, duration: 4, dotted: false, slashes: 3 },
  { strokes: 6, duration: 8, dotted: true, slashes: 2 },
  { strokes: 4, duration: 8, dotted: false, slashes: 2 },
  { strokes: 2, duration: 16, dotted: false, slashes: 1 },
];

/**
 * Decomposes the (N - 1) 32nd-note tremolo strokes of an odd N-er Ruf (3 <= N <= 33)
 * into 1 or 2 standard tremolo ghost note glyphs, ordered smallest-first with alternating
 * hands whenever a glyph contains an odd number of double-stroke pairs (strokes % 4 === 2).
 *
 * Examples:
 * - 11er-Ruf (10 strokes): 16th with 1 slash (2) + quarter with 3 slashes on opposite hand (8)
 * - 23er-Ruf (22 strokes): dotted 8th with 2 slashes (6) + half with 3 slashes on opposite hand (16)
 */
export function decomposeRufTremoloGlyphs(
  strokeCount: number,
  startHand: Hand,
): RufTremoloGlyph[] {
  let rem = Math.max(2, strokeCount - 1);
  if (rem % 2 === 1) {
    rem -= 1;
  }

  const picked: (typeof TREMOLO_GLYPH_UNITS)[number][] = [];
  for (const unit of TREMOLO_GLYPH_UNITS) {
    while (rem >= unit.strokes) {
      picked.push(unit);
      rem -= unit.strokes;
    }
  }

  // Order smallest pickup glyph first (e.g. 2 + 8 for 11er, 6 + 16 for 23er)
  picked.reverse();

  let currentHand: Hand = startHand;
  return picked.map((unit) => {
    const glyph: RufTremoloGlyph = {
      strokes: unit.strokes,
      duration: unit.duration,
      dotted: unit.dotted,
      slashes: unit.slashes,
      hand: currentHand,
    };
    if (unit.strokes % 4 === 2) {
      currentHand = currentHand === "right" ? "left" : "right";
    }
    return glyph;
  });
}
