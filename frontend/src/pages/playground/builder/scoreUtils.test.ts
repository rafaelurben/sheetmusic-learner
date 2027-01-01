/*
 * (C) 2026. - Rafael Urben
 */

import { describe, expect, it } from "vitest";
import { barDurationFraction, eqFrac, frac } from "./fraction.ts";
import {
  computeBeamingGroups,
  createEmptyBar,
  deleteEventInBar,
  findNextCountedNote,
  getBarTotalDuration,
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
});
