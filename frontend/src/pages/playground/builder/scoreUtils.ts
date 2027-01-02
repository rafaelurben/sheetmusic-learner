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
  scaleDurationByTuplet,
  subFrac,
  tupletRatioFor,
  tupletSpanFraction,
  tupletWrittenTotalFraction,
  ZERO_FRAC,
  type Fraction,
} from "./fraction.ts";
import type {
  BaseDuration,
  BeamingGroup,
  BeamSegment,
  BeamStub,
  CountedRuf,
  GhostAfter,
  GhostBefore,
  Hand,
  NoteOrnament,
  PositionedEvent,
  PositionedTuplet,
  ScoreBar,
  ScoreBarItem,
  ScoreEvent,
  ScoreTuplet,
  TupletActual,
  UncountedRuf,
} from "./types.ts";

export function createEventId(): string {
  return crypto.randomUUID();
}

export function getBarItemDuration(item: ScoreBarItem): Fraction {
  if (item.type === "tuplet") {
    return tupletSpanFraction(item.ratio, item.unitDuration);
  }
  return durationToFraction(item.duration, item.dotted);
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

/**
 * Returns flattened positioned events (walking into any ScoreTuplet children with
 * exact rational scaled offsets/durations) alongside positioned tuplet spans.
 */
export function getPositionedBarItems(bar: ScoreBar): {
  positioned: PositionedEvent[];
  tuplets: PositionedTuplet[];
} {
  const positioned: PositionedEvent[] = [];
  const tuplets: PositionedTuplet[] = [];
  let cursor = ZERO_FRAC;

  for (let itemIndex = 0; itemIndex < bar.events.length; itemIndex++) {
    const item = bar.events[itemIndex];
    if (item.type === "tuplet") {
      const tupletStart = cursor;
      const tupletDur = tupletSpanFraction(item.ratio, item.unitDuration);
      const tupletEnd = addFrac(tupletStart, tupletDur);
      const startFlatIndex = positioned.length;

      let innerCursor = tupletStart;
      for (const child of item.events) {
        const writtenDur = durationToFraction(child.duration, child.dotted);
        const scaledDur = scaleDurationByTuplet(writtenDur, item.ratio);
        const childEnd = addFrac(innerCursor, scaledDur);
        positioned.push({
          event: child,
          index: positioned.length,
          offset: innerCursor,
          duration: scaledDur,
          writtenDuration: writtenDur,
          endOffset: childEnd,
          tupletId: item.id,
          tupletRatio: item.ratio,
          tupletUnitDuration: item.unitDuration,
        });
        innerCursor = childEnd;
      }

      const endFlatIndex = Math.max(startFlatIndex, positioned.length - 1);
      tuplets.push({
        tuplet: item,
        itemIndex,
        offset: tupletStart,
        duration: tupletDur,
        endOffset: tupletEnd,
        startFlatIndex,
        endFlatIndex,
      });
      cursor = tupletEnd;
    } else {
      const dur = durationToFraction(item.duration, item.dotted);
      const endOffset = addFrac(cursor, dur);
      positioned.push({
        event: item,
        index: positioned.length,
        offset: cursor,
        duration: dur,
        writtenDuration: dur,
        endOffset,
      });
      cursor = endOffset;
    }
  }

  return { positioned, tuplets };
}

export function getPositionedEvents(bar: ScoreBar): PositionedEvent[] {
  return getPositionedBarItems(bar).positioned;
}

export function getBarTotalDuration(bar: ScoreBar): Fraction {
  return bar.events.reduce(
    (sum, item) => addFrac(sum, getBarItemDuration(item)),
    ZERO_FRAC,
  );
}

/**
 * Normalizes consecutive top-level rests in a ScoreBarItem list without touching notes or tuplets.
 */
export function normalizeAdjacentBarRests(
  items: ScoreBarItem[],
): ScoreBarItem[] {
  const out: ScoreBarItem[] = [];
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

  for (const item of items) {
    if (item.type === "rest") {
      pendingRest = addFrac(
        pendingRest,
        durationToFraction(item.duration, item.dotted),
      );
    } else {
      flushRests();
      out.push(item);
    }
  }
  flushRests();
  return out;
}

/**
 * Normalizes consecutive rests inside a flat ScoreEvent list (e.g. inside a tuplet).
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
  ghostBefore?: GhostBefore;
  ghostAfter?: GhostAfter;
  uncountedRufBefore?: UncountedRuf;
  countedRufToNext?: CountedRuf;
}

function buildScoreEvent(input: NewEventInput): ScoreEvent {
  return input.type === "note"
    ? {
        id: input.id ?? createEventId(),
        type: "note",
        duration: input.duration,
        dotted: input.dotted ? true : undefined,
        hand: input.hand ?? "right",
        ornament: input.ornament,
        ghostBefore: input.ghostBefore,
        ghostAfter: input.ghostAfter,
        uncountedRufBefore: input.uncountedRufBefore,
        countedRufToNext: input.countedRufToNext,
      }
    : {
        id: input.id ?? createEventId(),
        type: "rest",
        duration: input.duration,
        dotted: input.dotted ? true : undefined,
      };
}

/**
 * Splices a top-level item (ScoreEvent or ScoreTuplet) into a bar at `offset`.
 * Overflowing the bar's time signature is strictly rejected.
 */
function spliceTopLevelItemInBar(
  bar: ScoreBar,
  numerator: number,
  denominator: number,
  offset: Fraction,
  newItem: ScoreBarItem,
):
  | { ok: true; bar: ScoreBar }
  | { ok: false; reason: "overflow" | "invalid_gap" } {
  const barDur = barDurationFraction(numerator, denominator);
  const newDur = getBarItemDuration(newItem);
  const newEnd = addFrac(offset, newDur);

  if (ltFrac(offset, ZERO_FRAC) || gtFrac(newEnd, barDur)) {
    return { ok: false, reason: "overflow" };
  }

  const beforeItems: ScoreBarItem[] = [];
  const afterItems: ScoreBarItem[] = [];
  let cursor = ZERO_FRAC;
  let beforeEnd = ZERO_FRAC;
  let afterStart: Fraction | null = null;

  for (const item of bar.events) {
    const itemDur = getBarItemDuration(item);
    const itemEnd = addFrac(cursor, itemDur);
    if (lteFrac(itemEnd, offset)) {
      beforeItems.push(item);
      beforeEnd = itemEnd;
    } else if (gteFrac(cursor, newEnd)) {
      afterStart ??= cursor;
      afterItems.push(item);
    }
    cursor = itemEnd;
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

  const merged = normalizeAdjacentBarRests([
    ...beforeItems,
    ...leadingRests,
    newItem,
    ...trailingRests,
    ...afterItems,
  ]);

  return {
    ok: true,
    bar: { ...bar, events: merged },
  };
}

/**
 * Inserts or replaces a top-level event at `offset` in `bar`.
 */
export function placeEventInBar(
  bar: ScoreBar,
  numerator: number,
  denominator: number,
  offset: Fraction,
  input: NewEventInput,
): PlaceEventResult {
  const insertedEvent = buildScoreEvent(input);
  const res = spliceTopLevelItemInBar(
    bar,
    numerator,
    denominator,
    offset,
    insertedEvent,
  );
  if (!res.ok) {
    return res;
  }
  return {
    ok: true,
    bar: res.bar,
    insertedEventId: insertedEvent.id,
  };
}

/**
 * Inserts a ScoreTuplet (3:2, 5:4, or 6:4) at `offset` in `bar`.
 * Slot 0 is filled with `firstSlotInput` (e.g. the clicked note/rest with active brush),
 * and remaining slots are filled with rests of `unitDuration`.
 */
export function placeTupletInBar(
  bar: ScoreBar,
  numerator: number,
  denominator: number,
  offset: Fraction,
  actual: TupletActual,
  unitDuration: BaseDuration,
  firstSlotInput: Omit<NewEventInput, "duration" | "dotted">,
): PlaceEventResult {
  const ratio = tupletRatioFor(actual);
  const firstEvent = buildScoreEvent({
    ...firstSlotInput,
    duration: unitDuration,
    dotted: false,
  });

  const childEvents: ScoreEvent[] = [firstEvent];
  for (let i = 1; i < actual; i++) {
    childEvents.push({
      id: createEventId(),
      type: "rest",
      duration: unitDuration,
    });
  }

  const tuplet: ScoreTuplet = {
    id: createEventId(),
    type: "tuplet",
    ratio,
    unitDuration,
    events: childEvents,
  };

  const res = spliceTopLevelItemInBar(
    bar,
    numerator,
    denominator,
    offset,
    tuplet,
  );
  if (!res.ok) {
    return res;
  }
  return {
    ok: true,
    bar: res.bar,
    insertedEventId: firstEvent.id,
  };
}

/**
 * Inserts or replaces a child event (supporting mixed durations & rests) at `writtenOffset`
 * inside an existing ScoreTuplet. Overflowing the tuplet's written capacity is rejected.
 */
export function placeEventInsideTuplet(
  bar: ScoreBar,
  tupletId: string,
  writtenOffset: Fraction,
  input: NewEventInput,
): PlaceEventResult {
  const targetItem = bar.events.find(
    (item): item is ScoreTuplet =>
      item.type === "tuplet" && item.id === tupletId,
  );
  if (!targetItem) {
    return { ok: false, reason: "invalid_gap" };
  }

  const totalWritten = tupletWrittenTotalFraction(
    targetItem.ratio,
    targetItem.unitDuration,
  );
  const newDur = durationToFraction(input.duration, input.dotted);
  const newEnd = addFrac(writtenOffset, newDur);

  if (ltFrac(writtenOffset, ZERO_FRAC) || gtFrac(newEnd, totalWritten)) {
    return { ok: false, reason: "overflow" };
  }

  const beforeEvents: ScoreEvent[] = [];
  const afterEvents: ScoreEvent[] = [];
  let cursor = ZERO_FRAC;
  let beforeEnd = ZERO_FRAC;
  let afterStart: Fraction | null = null;

  for (const ev of targetItem.events) {
    const evDur = durationToFraction(ev.duration, ev.dotted);
    const evEnd = addFrac(cursor, evDur);
    if (lteFrac(evEnd, writtenOffset)) {
      beforeEvents.push(ev);
      beforeEnd = evEnd;
    } else if (gteFrac(cursor, newEnd)) {
      afterStart ??= cursor;
      afterEvents.push(ev);
    }
    cursor = evEnd;
  }

  const leadingGap = subFrac(writtenOffset, beforeEnd);
  const leadingRests = createRestEventsForFraction(leadingGap);
  if (!leadingRests) {
    return { ok: false, reason: "invalid_gap" };
  }

  const trailingTarget = afterStart ?? totalWritten;
  const trailingGap = subFrac(trailingTarget, newEnd);
  const trailingRests = createRestEventsForFraction(trailingGap);
  if (!trailingRests) {
    return { ok: false, reason: "invalid_gap" };
  }

  const insertedEvent = buildScoreEvent(input);
  const nextChildren = normalizeAdjacentRests([
    ...beforeEvents,
    ...leadingRests,
    insertedEvent,
    ...trailingRests,
    ...afterEvents,
  ]);

  const updatedBar: ScoreBar = {
    ...bar,
    events: bar.events.map((item) =>
      item.type === "tuplet" && item.id === tupletId
        ? { ...item, events: nextChildren }
        : item,
    ),
  };

  return {
    ok: true,
    bar: updatedBar,
    insertedEventId: insertedEvent.id,
  };
}

export function deleteEventInBar(bar: ScoreBar, eventId: string): ScoreBar {
  const nextItems = bar.events.map((item): ScoreBarItem => {
    if (item.type === "tuplet") {
      const hasChild = item.events.some((ev) => ev.id === eventId);
      if (!hasChild) return item;
      const nextChildren = item.events.map((ev): ScoreEvent =>
        ev.id === eventId
          ? {
              id: createEventId(),
              type: "rest",
              duration: ev.duration,
              dotted: ev.dotted,
            }
          : ev,
      );
      return {
        ...item,
        events: normalizeAdjacentRests(nextChildren),
      };
    }
    if (item.id !== eventId) {
      return item;
    }
    return {
      id: createEventId(),
      type: "rest",
      duration: item.duration,
      dotted: item.dotted,
    };
  });

  return {
    ...bar,
    events: normalizeAdjacentBarRests(nextItems),
  };
}

/**
 * Removes a ScoreTuplet container and replaces its metric span with standard rests.
 */
export function deleteTupletInBar(bar: ScoreBar, tupletId: string): ScoreBar {
  const nextItems: ScoreBarItem[] = [];
  for (const item of bar.events) {
    if (item.type === "tuplet" && item.id === tupletId) {
      const span = tupletSpanFraction(item.ratio, item.unitDuration);
      const rests = createRestEventsForFraction(span) ?? [];
      nextItems.push(...rests);
    } else {
      nextItems.push(item);
    }
  }
  return {
    ...bar,
    events: normalizeAdjacentBarRests(nextItems),
  };
}

export interface UpdateEventPatch {
  duration?: BaseDuration;
  dotted?: boolean;
  hand?: Hand;
  ornament?: NoteOrnament | null;
  ghostBefore?: GhostBefore | null;
  ghostAfter?: GhostAfter | null;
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
  const { positioned } = getPositionedBarItems(bar);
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
    ghostBefore:
      patch.ghostBefore === null
        ? undefined
        : (patch.ghostBefore ?? found.event.ghostBefore),
    ghostAfter:
      patch.ghostAfter === null
        ? undefined
        : (patch.ghostAfter ?? found.event.ghostAfter),
    uncountedRufBefore:
      patch.uncountedRufBefore === null
        ? undefined
        : (patch.uncountedRufBefore ?? found.event.uncountedRufBefore),
    countedRufToNext:
      patch.countedRufToNext === null
        ? undefined
        : (patch.countedRufToNext ?? found.event.countedRufToNext),
  };

  if (found.tupletId) {
    if (durationChanged) {
      // Find written offset within the tuplet
      const tuplet = bar.events.find(
        (item): item is ScoreTuplet =>
          item.type === "tuplet" && item.id === found.tupletId,
      );
      if (!tuplet) {
        return { ok: true, bar, insertedEventId: eventId };
      }
      let writtenOffset = ZERO_FRAC;
      for (const child of tuplet.events) {
        if (child.id === eventId) break;
        writtenOffset = addFrac(
          writtenOffset,
          durationToFraction(child.duration, child.dotted),
        );
      }
      return placeEventInsideTuplet(
        bar,
        found.tupletId,
        writtenOffset,
        nextEvent,
      );
    }

    const updatedItems = bar.events.map((item): ScoreBarItem => {
      if (item.type !== "tuplet" || item.id !== found.tupletId) return item;
      return {
        ...item,
        events: item.events.map((ev) =>
          ev.id === eventId
            ? {
                ...ev,
                hand: ev.type === "note" ? nextEvent.hand : undefined,
                ornament: ev.type === "note" ? nextEvent.ornament : undefined,
                ghostBefore:
                  ev.type === "note" ? nextEvent.ghostBefore : undefined,
                ghostAfter:
                  ev.type === "note" ? nextEvent.ghostAfter : undefined,
                uncountedRufBefore:
                  ev.type === "note" ? nextEvent.uncountedRufBefore : undefined,
                countedRufToNext:
                  ev.type === "note" ? nextEvent.countedRufToNext : undefined,
              }
            : ev,
        ),
      };
    });
    return {
      ok: true,
      bar: { ...bar, events: updatedItems },
      insertedEventId: eventId,
    };
  }

  if (durationChanged) {
    return placeEventInBar(
      bar,
      numerator,
      denominator,
      found.offset,
      nextEvent,
    );
  }

  const updatedEvents = bar.events.map((item): ScoreBarItem =>
    item.type !== "tuplet" && item.id === eventId
      ? {
          ...item,
          hand: item.type === "note" ? nextEvent.hand : undefined,
          ornament: item.type === "note" ? nextEvent.ornament : undefined,
          ghostBefore: item.type === "note" ? nextEvent.ghostBefore : undefined,
          ghostAfter: item.type === "note" ? nextEvent.ghostAfter : undefined,
          uncountedRufBefore:
            item.type === "note" ? nextEvent.uncountedRufBefore : undefined,
          countedRufToNext:
            item.type === "note" ? nextEvent.countedRufToNext : undefined,
        }
      : item,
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
        events: normalizeAdjacentBarRests([...existing.events, ...padding]),
      });
      continue;
    }

    // Meter shrank: keep top-level items that fit within barDur, fill any remainder with rests
    const kept: ScoreBarItem[] = [];
    let cursor = ZERO_FRAC;
    for (const item of existing.events) {
      const dur = getBarItemDuration(item);
      const nextCursor = addFrac(cursor, dur);
      if (lteFrac(nextCursor, barDur)) {
        kept.push(item);
        cursor = nextCursor;
      } else {
        break;
      }
    }
    const remainder = subFrac(barDur, cursor);
    const padding = createRestEventsForFraction(remainder) ?? [];
    result.push({
      barNumber: barNum,
      events: normalizeAdjacentBarRests([...kept, ...padding]),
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
 * Finds the next counted note for a gebundener Ruf, skipping over any intervening rests
 * (within the same bar or across barlines).
 * Operates on flattened events so Rufe can enter, stay inside, or exit tuplets seamlessly.
 */
export function findNextCountedNote(
  bars: ScoreBar[],
  barNumber: number,
  flatEventIndex: number,
): NextCountedNoteRef | null {
  const currentBarIdx = bars.findIndex((b) => b.barNumber === barNumber);
  if (currentBarIdx < 0) return null;

  const currentPositioned = getPositionedEvents(bars[currentBarIdx]);
  for (let i = flatEventIndex + 1; i < currentPositioned.length; i++) {
    const ev = currentPositioned[i].event;
    if (ev.type === "note") {
      return { barNumber, eventIndex: i, event: ev };
    }
  }

  // Continue scanning subsequent bars, skipping any intervening rests
  for (let bIdx = currentBarIdx + 1; bIdx < bars.length; bIdx++) {
    const nextBar = bars[bIdx];
    const nextPositioned = getPositionedEvents(nextBar);
    for (let i = 0; i < nextPositioned.length; i++) {
      const ev = nextPositioned[i].event;
      if (ev.type === "note") {
        return {
          barNumber: nextBar.barNumber,
          eventIndex: i,
          event: ev,
        };
      }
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
 * including:
 * - Beamable rests (1/8..1/64) bridged inside a Notenpaket for readability (primary 8th beam spans across interior rests)
 * - Klakom Anhang Abb. 4 (separating 32nd/64th subdivisions with a single 8th beam)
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
    // Keep leading rests inside the Notenpaket (beam starts under the leading pause),
    // and only trim trailing rests since there is no following stem to anchor the right end.
    let end = current.length - 1;
    while (end >= 0 && current[end].event.type === "rest") {
      end--;
    }
    const trimmed = current.slice(0, end + 1);
    const noteCount = trimmed.filter((it) => it.event.type === "note").length;
    if (noteCount >= 1 && trimmed.length >= 2) {
      groups.push(buildBeamingGroup(trimmed));
    }
    current = [];
    currentPkg = -1;
  };

  for (const item of positioned) {
    const beams = getBeamCount(item.event.duration);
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

/**
 * Klakom Merkblatt 2020 Anhang Abb. 3:
 * Tuplets require boundary ticks (Begrenzungsstriche, `\ 3 /`) when they do NOT form
 * a self-contained beamed Notenpaket (e.g. part of a larger beam group, contains rests,
 * or consists of unbeamed notes like quarter-note triplets).
 */
export function tupletNeedsBrackets(
  tuplet: PositionedTuplet,
  beamingGroups: BeamingGroup[],
  positioned: PositionedEvent[],
): boolean {
  const expectedCount = tuplet.endFlatIndex - tuplet.startFlatIndex + 1;
  if (expectedCount < 2) {
    return true;
  }

  for (let i = tuplet.startFlatIndex; i <= tuplet.endFlatIndex; i++) {
    if (positioned[i]?.event.type !== "note") {
      return true;
    }
  }

  const matchingGroup = beamingGroups.find(
    (g) =>
      g.eventIndices.length === expectedCount &&
      g.eventIndices[0] === tuplet.startFlatIndex &&
      g.eventIndices[g.eventIndices.length - 1] === tuplet.endFlatIndex,
  );

  return !matchingGroup;
}

function buildBeamingGroup(items: PositionedEvent[]): BeamingGroup {
  const noteIndices = items
    .filter((it) => it.event.type === "note")
    .map((it) => it.index);
  const beamCounts = items.map((it) =>
    it.event.type === "note" ? getBeamCount(it.event.duration) : 0,
  );
  const segments: BeamSegment[] = [];
  const stubs: BeamStub[] = [];

  // Primary 8th beam spans continuously from first item (including a leading rest) to the last note
  segments.push({
    fromIndex: items[0].index,
    toIndex: items[items.length - 1].index,
    beamLevel: 1,
  });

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

  return { eventIndices: noteIndices, segments, stubs };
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

/**
 * Returns written grid snap offsets inside a tuplet (stepped by the finer of unitDuration or gridSubdivision).
 */
export function getTupletWrittenGridOffsets(
  tuplet: ScoreTuplet,
  gridSubdivision: BaseDuration,
): Fraction[] {
  const totalWritten = tupletWrittenTotalFraction(
    tuplet.ratio,
    tuplet.unitDuration,
  );
  const effectiveStepDen = Math.max(tuplet.unitDuration, gridSubdivision);
  const step = frac(1, effectiveStepDen);
  const offsets: Fraction[] = [];
  let cursor = ZERO_FRAC;
  while (ltFrac(cursor, totalWritten)) {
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
