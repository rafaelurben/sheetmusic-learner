/*
 * (C) 2026. - Rafael Urben
 */

import { describe, expect, it, vi } from "vitest";
import type { PieceStructureDto } from "@/api/generated/openapi";

vi.mock("@/service/metronomeService.ts", () => ({
  metronomeService: {
    initializeAudioContext: vi.fn().mockResolvedValue(undefined),
    playMetronomePlaylist: vi.fn(() => vi.fn()),
  },
}));

import { compileDrumPlayback } from "./drumSynthService.ts";
import type { ScoreBar } from "./types.ts";

function makeStructure(bpm = 120): PieceStructureDto {
  return {
    schemaVersion: 1,
    version: 1,
    totalBars: 1,
    meterChanges: [
      {
        id: "m1",
        startBar: 1,
        numerator: 2,
        denominator: 4,
        beatPattern: null,
        bpmDisplayUnit: null,
      },
    ],
    tempoEvents: [
      {
        id: "t1",
        type: "SET",
        startBar: 1,
        startBeat: 1,
        endBar: null,
        endBeat: null,
        startBpm: null,
        targetBpm: bpm,
        curve: null,
        label: null,
      },
    ],
    repeatRules: [],
    pauseRules: [],
    sections: [],
  };
}

describe("compileDrumPlayback ornaments & Auftakt-Rufe", () => {
  it("plays a right Doublé as a right hit ~1/16 before + left Schlepp + right main hit", () => {
    // At 120 BPM in 2/4: quarter = 500ms, whole = 2000ms, 16th = 125ms
    const bars: ScoreBar[] = [
      {
        barNumber: 1,
        events: [
          { id: "r1", type: "rest", duration: 4 },
          {
            id: "n1",
            type: "note",
            duration: 4,
            hand: "right",
            ornament: { kind: "double" },
          },
        ],
      },
    ];

    const { drum } = compileDrumPlayback(makeStructure(120), bars);
    expect(drum.hits).toHaveLength(3);
    // 1. Early same-hand (right) hit at 500 - 125 = 375ms
    expect(drum.hits[0].hand).toBe("right");
    expect(drum.hits[0].offsetMs).toBeCloseTo(375, 1);
    // 2. Schlepp (left) hit at 500 - 28 = 472ms
    expect(drum.hits[1].hand).toBe("left");
    expect(drum.hits[1].offsetMs).toBeCloseTo(472, 1);
    // 3. Main (right) hit at 500ms
    expect(drum.hits[2].hand).toBe("right");
    expect(drum.hits[2].offsetMs).toBeCloseTo(500, 1);
  });

  it("spaces a 5er-Auftakt-Ruf as 4 x 32nd notes starting an 8th before the landing note", () => {
    // At 120 BPM in 2/4: quarter = 500ms, 8th = 250ms, 32nd = 62.5ms
    const bars: ScoreBar[] = [
      {
        barNumber: 1,
        events: [
          { id: "r1", type: "rest", duration: 4 },
          {
            id: "n1",
            type: "note",
            duration: 4,
            hand: "left",
            uncountedRufBefore: {
              startHand: "right",
              strokeCount: 5,
              tremoloSlashes: 2,
            },
          },
        ],
      },
    ];

    const { drum } = compileDrumPlayback(makeStructure(120), bars);
    // 4 upbeat strokes + 1 landing stroke = 5
    expect(drum.hits).toHaveLength(5);
    expect(drum.hits.map((h) => h.offsetMs)).toEqual([
      250, 312.5, 375, 437.5, 500,
    ]);
  });

  it("spaces a 9er-Auftakt-Ruf as 8 x 32nd notes starting a quarter before the landing note", () => {
    // At 120 BPM in 2/4: quarter = 500ms, 32nd = 62.5ms
    const bars: ScoreBar[] = [
      {
        barNumber: 1,
        events: [
          { id: "r1", type: "rest", duration: 4 },
          {
            id: "n1",
            type: "note",
            duration: 4,
            hand: "left",
            uncountedRufBefore: {
              startHand: "right",
              strokeCount: 9,
              tremoloSlashes: 3,
            },
          },
        ],
      },
    ];

    const { drum } = compileDrumPlayback(makeStructure(120), bars);
    expect(drum.hits).toHaveLength(9);
    expect(drum.hits[0].offsetMs).toBeCloseTo(0, 1); // 500 - 500 (quarter note before)
    expect(drum.hits[8].offsetMs).toBeCloseTo(500, 1);
  });
});
