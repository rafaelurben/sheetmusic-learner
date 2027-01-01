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

describe("compileDrumPlayback ornaments & Rufe", () => {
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
    expect(drum.hits[0].hand).toBe("right");
    expect(drum.hits[0].offsetMs).toBeCloseTo(375, 1);
    expect(drum.hits[1].hand).toBe("left");
    expect(drum.hits[1].offsetMs).toBeCloseTo(472, 1);
    expect(drum.hits[2].hand).toBe("right");
    expect(drum.hits[2].offsetMs).toBeCloseTo(500, 1);
  });

  it("plays a right-handed Auftakt 5er-Ruf as 6 hits: Schlepp(L) + RR + LL + Abschlag(R)", () => {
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
            hand: "right",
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
    expect(drum.hits).toHaveLength(6);
    expect(drum.hits.map((h) => h.hand)).toEqual([
      "left", // Schlepp
      "right",
      "right",
      "left",
      "left",
      "right", // Abschlag
    ]);
    expect(drum.hits.map((h) => h.offsetMs)).toEqual([
      222, 250, 312.5, 375, 437.5, 500,
    ]);
  });

  it("plays a right-handed gebundener 5er-Ruf as 6 hits: Einschlag(L) + RR + LL + Abschlag(R)", () => {
    const bars: ScoreBar[] = [
      {
        barNumber: 1,
        events: [
          {
            id: "n1",
            type: "note",
            duration: 4,
            hand: "left",
            countedRufToNext: {
              strokeCount: 5,
              tremoloSlashes: 2,
            },
          },
          {
            id: "n2",
            type: "note",
            duration: 4,
            hand: "right",
          },
        ],
      },
    ];

    const { drum } = compileDrumPlayback(makeStructure(120), bars);
    expect(drum.hits).toHaveLength(6);
    expect(drum.hits.map((h) => h.hand)).toEqual([
      "left", // Einschlag
      "right",
      "right",
      "left",
      "left",
      "right", // Abschlag
    ]);
    expect(drum.hits[0].offsetMs).toBeCloseTo(0, 1);
    expect(drum.hits[5].offsetMs).toBeCloseTo(500, 1);
  });

  it("plays a right-handed gebundener 7er-Ruf as 8 hits: Einschlag(R) + LL + RR + LL + Abschlag(R)", () => {
    const bars: ScoreBar[] = [
      {
        barNumber: 1,
        events: [
          {
            id: "n1",
            type: "note",
            duration: 4,
            hand: "right",
            countedRufToNext: {
              strokeCount: 7,
              tremoloSlashes: 2,
            },
          },
          {
            id: "n2",
            type: "note",
            duration: 4,
            hand: "right",
          },
        ],
      },
    ];

    const { drum } = compileDrumPlayback(makeStructure(120), bars);
    expect(drum.hits).toHaveLength(8);
    expect(drum.hits.map((h) => h.hand)).toEqual([
      "right", // Einschlag
      "left",
      "left",
      "right",
      "right",
      "left",
      "left",
      "right", // Abschlag
    ]);
    expect(drum.hits[0].offsetMs).toBeCloseTo(0, 1);
    expect(drum.hits[7].offsetMs).toBeCloseTo(500, 1);
  });

  it("plays double-Einschlag 5er-Ruf (same hand) as 5 hits: RRLLR", () => {
    const bars: ScoreBar[] = [
      {
        barNumber: 1,
        events: [
          {
            id: "n1",
            type: "note",
            duration: 4,
            hand: "right",
            countedRufToNext: { strokeCount: 5, tremoloSlashes: 2 },
          },
          { id: "n2", type: "note", duration: 4, hand: "right" },
        ],
      },
    ];

    const { drum } = compileDrumPlayback(makeStructure(120), bars);
    expect(drum.hits).toHaveLength(5);
    expect(drum.hits.map((h) => h.hand)).toEqual([
      "right",
      "right",
      "left",
      "left",
      "right",
    ]);
  });

  it("plays double-Einschlag 7er-Ruf (opposite hands) as 7 hits: RRLLRRL", () => {
    const bars: ScoreBar[] = [
      {
        barNumber: 1,
        events: [
          {
            id: "n1",
            type: "note",
            duration: 4,
            hand: "right",
            countedRufToNext: { strokeCount: 7, tremoloSlashes: 2 },
          },
          { id: "n2", type: "note", duration: 4, hand: "left" },
        ],
      },
    ];

    const { drum } = compileDrumPlayback(makeStructure(120), bars);
    expect(drum.hits).toHaveLength(7);
    expect(drum.hits.map((h) => h.hand)).toEqual([
      "right",
      "right",
      "left",
      "left",
      "right",
      "right",
      "left",
    ]);
  });
});
