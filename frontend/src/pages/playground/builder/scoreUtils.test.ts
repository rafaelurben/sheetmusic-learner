/*
 * (C) 2026. - Rafael Urben
 */

import { describe, expect, it } from "vitest";
import { barDurationFraction, eqFrac, frac } from "./fraction.ts";
import {
  computeBeamingGroups,
  createEmptyBar,
  decomposeRufTremoloGlyphs,
  deleteEventInBar,
  deleteTupletInBar,
  findNextCountedNote,
  getBarTotalDuration,
  getGebundenerRufMode,
  getPositionedBarItems,
  getPositionedEvents,
  placeEventInBar,
  placeEventInsideTuplet,
  placeTupletInBar,
  tupletNeedsBrackets,
} from "./scoreUtils.ts";
import { createDefaultPlaygroundState } from "./defaultScore.ts";
import { applyLocalStructureCommand } from "./localStructureReducer.ts";

describe("scoreUtils", () => {
  it("prevents overflowing a bar and fills remaining space with rests", () => {
    const bar = createEmptyBar(1, 2, 4);
    // Placing a dotted half (3/4) in a 2/4 bar must fail
    const overflow = placeEventInBar(bar, 2, 4, frac(0, 1), {
      type: "note",
      duration: 2,
      dotted: true,
      hand: "right",
    });
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) {
      expect(overflow.reason).toBe("overflow");
    }

    // Placing an 8th note at offset 1/8 in 2/4 leaves 1/8 before and 1/4 after
    const placed = placeEventInBar(bar, 2, 4, frac(1, 8), {
      type: "note",
      duration: 8,
      hand: "left",
    });
    expect(placed.ok).toBe(true);
    if (placed.ok) {
      expect(
        eqFrac(getBarTotalDuration(placed.bar), barDurationFraction(2, 4)),
      ).toBe(true);
      expect(
        placed.bar.events.map((e) =>
          e.type === "tuplet"
            ? `tuplet:${e.ratio.actual}`
            : `${e.type}:${e.duration}`,
        ),
      ).toEqual(["rest:8", "note:8", "rest:4"]);
    }
  });

  it("replaces deleted notes with merged rests", () => {
    const bar = createEmptyBar(1, 2, 4);
    const placed = placeEventInBar(bar, 2, 4, frac(0, 1), {
      type: "note",
      duration: 4,
      hand: "right",
    });
    expect(placed.ok).toBe(true);
    if (placed.ok) {
      const deleted = deleteEventInBar(placed.bar, placed.insertedEventId);
      expect(deleted.events).toHaveLength(1);
      const first = deleted.events[0];
      expect(first.type).toBe("rest");
      if (first.type === "rest") {
        expect(first.duration).toBe(2);
      }
    }
  });

  it("resolves cross-bar counted Ruf targets", () => {
    const state = createDefaultPlaygroundState();
    const bar2 = state.bars[1];
    const lastIdx = bar2.events.length - 1;
    const next = findNextCountedNote(state.bars, 2, lastIdx);
    expect(next).not.toBeNull();
    expect(next?.barNumber).toBe(3);
    expect(next?.eventIndex).toBe(0);
    expect(next?.event.id).toBe("ex-3-1");
  });

  it("computes automatic Klakom Notenpakete and Abb. 4 32nd separation", () => {
    const bar = {
      barNumber: 1,
      events: [
        {
          id: "1",
          type: "note" as const,
          duration: 32 as const,
          hand: "right" as const,
        },
        {
          id: "2",
          type: "note" as const,
          duration: 32 as const,
          hand: "left" as const,
        },
        {
          id: "3",
          type: "note" as const,
          duration: 32 as const,
          hand: "right" as const,
        },
        {
          id: "4",
          type: "note" as const,
          duration: 32 as const,
          hand: "left" as const,
        },
        {
          id: "5",
          type: "note" as const,
          duration: 16 as const,
          hand: "right" as const,
        },
        {
          id: "6",
          type: "note" as const,
          duration: 16 as const,
          hand: "left" as const,
        },
        { id: "7", type: "rest" as const, duration: 4 as const },
      ],
    };
    const positioned = getPositionedEvents(bar);
    const groups = computeBeamingGroups(positioned, 2, 4);
    expect(groups).toHaveLength(1);
    // Level 1 spans all 6 notes (0..5)
    expect(groups[0].segments).toContainEqual({
      fromIndex: 0,
      toIndex: 5,
      beamLevel: 1,
    });
    // Level 2 is split at the 8th boundary (0..3 and 4..5) per Klakom Abb. 4
    expect(groups[0].segments).toContainEqual({
      fromIndex: 0,
      toIndex: 3,
      beamLevel: 2,
    });
    expect(groups[0].segments).toContainEqual({
      fromIndex: 4,
      toIndex: 5,
      beamLevel: 2,
    });
    expect(groups[0].segments).toContainEqual({
      fromIndex: 0,
      toIndex: 3,
      beamLevel: 3,
    });
  });

  it("reconciles bars when structure commands insert bars or change meter", () => {
    const initial = createDefaultPlaygroundState();
    const afterInsert = applyLocalStructureCommand(initial, {
      expectedVersion: initial.structure.version,
      commandType: "INSERT_BARS",
      atBar: 5,
      count: 2,
    });
    expect(afterInsert.structure.totalBars).toBe(6);
    expect(afterInsert.bars).toHaveLength(6);

    const afterMeter = applyLocalStructureCommand(afterInsert, {
      expectedVersion: afterInsert.structure.version,
      commandType: "UPSERT_METER_CHANGE",
      startBar: 5,
      numerator: 6,
      denominator: 8,
    });
    expect(
      eqFrac(
        getBarTotalDuration(afterMeter.bars[4]),
        barDurationFraction(6, 8),
      ),
    ).toBe(true);
  });

  it("classifies gebundene Rufe into single-einschlag vs double-einschlag", () => {
    // (n - 1) % 4 === 0: opposite -> single, same -> double
    expect(getGebundenerRufMode(5, "left", "right")).toBe("single-einschlag");
    expect(getGebundenerRufMode(5, "right", "left")).toBe("single-einschlag");
    expect(getGebundenerRufMode(5, "right", "right")).toBe("double-einschlag");
    expect(getGebundenerRufMode(9, "left", "left")).toBe("double-einschlag");

    // (n - 1) % 4 === 2: same -> single, opposite -> double
    expect(getGebundenerRufMode(7, "right", "right")).toBe("single-einschlag");
    expect(getGebundenerRufMode(11, "left", "left")).toBe("single-einschlag");
    expect(getGebundenerRufMode(7, "right", "left")).toBe("double-einschlag");
    expect(getGebundenerRufMode(7, "left", "right")).toBe("double-einschlag");
  });

  it("decomposes tremolo ghost notes to exact stroke counts up to 33er", () => {
    // 11er-Ruf (10 strokes): 16th w/ 1 slash (2) + quarter w/ 3 slashes on opposite hand (8)
    expect(decomposeRufTremoloGlyphs(11, "left")).toEqual([
      { strokes: 2, duration: 16, dotted: false, slashes: 1, hand: "left" },
      { strokes: 8, duration: 4, dotted: false, slashes: 3, hand: "right" },
    ]);

    // 23er-Ruf (22 strokes): dotted 8th w/ 2 slashes (6) + half w/ 3 slashes on opposite hand (16)
    expect(decomposeRufTremoloGlyphs(23, "left")).toEqual([
      { strokes: 6, duration: 8, dotted: true, slashes: 2, hand: "left" },
      { strokes: 16, duration: 2, dotted: false, slashes: 3, hand: "right" },
    ]);

    // 33er-Ruf (32 strokes): whole note w/ 3 slashes
    expect(decomposeRufTremoloGlyphs(33, "right")).toEqual([
      { strokes: 32, duration: 1, dotted: false, slashes: 3, hand: "right" },
    ]);
  });

  it("places tuplets, supports mixed durations inside them, and deletes back to rests", () => {
    const bar = createEmptyBar(1, 2, 4);
    // Stamp an 8th-note triplet (3:2, span 1/4) at beat 1
    const res = placeTupletInBar(bar, 2, 4, frac(0, 1), 3, 8, {
      type: "note",
      hand: "right",
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(
      eqFrac(getBarTotalDuration(res.bar), barDurationFraction(2, 4)),
    ).toBe(true);
    const { positioned, tuplets } = getPositionedBarItems(res.bar);
    expect(tuplets).toHaveLength(1);
    expect(tuplets[0].tuplet.ratio).toEqual({ actual: 3, normal: 2 });
    // 3 child events inside tuplet + 1 trailing quarter rest = 4 flattened events
    expect(positioned).toHaveLength(4);
    expect(eqFrac(positioned[0].duration, frac(1, 12))).toBe(true);

    // Mixed duration inside triplet: place a quarter note (written 1/4) at written offset 0,
    // leaving an 8th rest (written 1/8) at written offset 1/4!
    const mixed = placeEventInsideTuplet(
      res.bar,
      tuplets[0].tuplet.id,
      frac(0, 1),
      { type: "note", duration: 4, hand: "right" },
    );
    expect(mixed.ok).toBe(true);
    if (!mixed.ok) return;
    const afterMixed = getPositionedBarItems(mixed.bar);
    expect(afterMixed.positioned[0].event.duration).toBe(4);
    expect(eqFrac(afterMixed.positioned[0].duration, frac(1, 6))).toBe(true);
    expect(afterMixed.positioned[1].event.type).toBe("rest");
    expect(afterMixed.positioned[1].event.duration).toBe(8);
    expect(eqFrac(afterMixed.positioned[1].duration, frac(1, 12))).toBe(true);

    // Overflow inside tuplet must be rejected
    const overflow = placeEventInsideTuplet(
      res.bar,
      tuplets[0].tuplet.id,
      frac(1, 4),
      { type: "note", duration: 4, hand: "left" },
    );
    expect(overflow.ok).toBe(false);

    // Deleting the tuplet restores a clean 2/4 bar of rests
    const removed = deleteTupletInBar(mixed.bar, tuplets[0].tuplet.id);
    expect(
      eqFrac(getBarTotalDuration(removed), barDurationFraction(2, 4)),
    ).toBe(true);
    expect(removed.events).toHaveLength(1);
    expect(removed.events[0].type).toBe("rest");
  });

  it("applies Klakom Anhang Abb. 3 bracket rules for tuplets", () => {
    // 1. Self-contained 6-tuplet of 16ths filling beat 1 (all notes) -> NO brackets needed
    const selfContainedBar = {
      barNumber: 1,
      events: [
        {
          id: "t6",
          type: "tuplet" as const,
          ratio: { actual: 6 as const, normal: 4 },
          unitDuration: 16 as const,
          events: Array.from({ length: 6 }, (_, i) => ({
            id: `n${i}`,
            type: "note" as const,
            duration: 16 as const,
            hand: i % 2 === 0 ? ("right" as const) : ("left" as const),
          })),
        },
        { id: "r1", type: "rest" as const, duration: 4 as const },
      ],
    };
    const sc = getPositionedBarItems(selfContainedBar);
    const scGroups = computeBeamingGroups(sc.positioned, 2, 4);
    expect(tupletNeedsBrackets(sc.tuplets[0], scGroups, sc.positioned)).toBe(
      false,
    );

    // 2. 16th-triplet (span 1/8) beamed together with an 8th note in the same quarter beat -> brackets REQUIRED
    const partialBar = {
      barNumber: 1,
      events: [
        {
          id: "t3",
          type: "tuplet" as const,
          ratio: { actual: 3 as const, normal: 2 },
          unitDuration: 16 as const,
          events: Array.from({ length: 3 }, (_, i) => ({
            id: `p${i}`,
            type: "note" as const,
            duration: 16 as const,
            hand: "right" as const,
          })),
        },
        {
          id: "after8",
          type: "note" as const,
          duration: 8 as const,
          hand: "left" as const,
        },
        { id: "r2", type: "rest" as const, duration: 4 as const },
      ],
    };
    const pb = getPositionedBarItems(partialBar);
    const pbGroups = computeBeamingGroups(pb.positioned, 2, 4);
    expect(tupletNeedsBrackets(pb.tuplets[0], pbGroups, pb.positioned)).toBe(
      true,
    );
  });

  it("bridges interior rests inside a beamed Notenpaket with secondary-beam stubs", () => {
    // 8th note + 16th rest + 16th note in beat 1 of 2/4
    const bar = {
      barNumber: 1,
      events: [
        {
          id: "n1",
          type: "note" as const,
          duration: 8 as const,
          hand: "right" as const,
        },
        { id: "r1", type: "rest" as const, duration: 16 as const },
        {
          id: "n2",
          type: "note" as const,
          duration: 16 as const,
          hand: "left" as const,
        },
        { id: "r2", type: "rest" as const, duration: 4 as const },
      ],
    };
    const positioned = getPositionedEvents(bar);
    const groups = computeBeamingGroups(positioned, 2, 4);
    expect(groups).toHaveLength(1);
    expect(groups[0].eventIndices).toEqual([0, 2]);
    expect(groups[0].segments).toContainEqual({
      fromIndex: 0,
      toIndex: 2,
      beamLevel: 1,
    });
    expect(groups[0].stubs).toContainEqual({
      eventIndex: 2,
      direction: "left",
      beamLevel: 2,
    });
  });

  it("starts a beamed Notenpaket under a leading pause (e.g. 16th rest + 8th note + 16th note)", () => {
    const bar = {
      barNumber: 1,
      events: [
        { id: "r1", type: "rest" as const, duration: 16 as const },
        {
          id: "n1",
          type: "note" as const,
          duration: 8 as const,
          hand: "right" as const,
        },
        {
          id: "n2",
          type: "note" as const,
          duration: 16 as const,
          hand: "left" as const,
        },
        { id: "r2", type: "rest" as const, duration: 4 as const },
      ],
    };
    const positioned = getPositionedEvents(bar);
    const groups = computeBeamingGroups(positioned, 2, 4);
    expect(groups).toHaveLength(1);
    expect(groups[0].eventIndices).toEqual([1, 2]);
    // Primary 8th beam starts under the leading 16th rest (index 0) and spans to index 2
    expect(groups[0].segments).toContainEqual({
      fromIndex: 0,
      toIndex: 2,
      beamLevel: 1,
    });
    expect(groups[0].stubs).toContainEqual({
      eventIndex: 2,
      direction: "left",
      beamLevel: 2,
    });
  });

  it("resolves gebundene Rufe across intervening rests", () => {
    // Quarter note (9er-Ruf) + 16th rest + landing note
    const bars = [
      {
        barNumber: 1,
        events: [
          {
            id: "n1",
            type: "note" as const,
            duration: 4 as const,
            hand: "left" as const,
            countedRufToNext: { strokeCount: 9, tremoloSlashes: 3 as const },
          },
          { id: "r1", type: "rest" as const, duration: 16 as const },
          {
            id: "n2",
            type: "note" as const,
            duration: 16 as const,
            hand: "right" as const,
          },
          { id: "r2", type: "rest" as const, duration: 8 as const },
        ],
      },
    ];
    const target = findNextCountedNote(bars, 1, 0);
    expect(target).not.toBeNull();
    expect(target?.event.id).toBe("n2");
  });
});
