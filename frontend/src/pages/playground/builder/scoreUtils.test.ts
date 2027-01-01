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
  findNextCountedNote,
  getBarTotalDuration,
  getGebundenerRufMode,
  getPositionedEvents,
  placeEventInBar,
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
      expect(placed.bar.events.map((e) => `${e.type}:${e.duration}`)).toEqual([
        "rest:8",
        "note:8",
        "rest:4",
      ]);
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
      expect(deleted.events[0].type).toBe("rest");
      expect(deleted.events[0].duration).toBe(2);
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
});
