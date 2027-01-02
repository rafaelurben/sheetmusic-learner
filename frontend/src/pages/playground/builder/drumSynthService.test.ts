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

import {
  compileDrumPlayback,
  DOUBLE_AFTER_FIRST_32NDS,
  DOUBLE_AFTER_SECOND_32NDS,
  DOUBLE_BEFORE_FIRST_32NDS,
  DOUBLE_BEFORE_SECOND_32NDS,
  NACHSCHLAG_32NDS,
  VORSCHLAG_32NDS,
} from "./drumSynthService.ts";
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

  it("times triplet and quintuplet child hits accurately from exact rational offsets", () => {
    // At 120 BPM in 2/4: beat 1 = [0..500ms], beat 2 = [500..1000ms]
    // Beat 1: 8th-note triplet (3 hits at 0, 166.67, 333.33ms)
    // Beat 2: 16th-note quintuplet (5 hits at 500, 600, 700, 800, 900ms)
    const bars: ScoreBar[] = [
      {
        barNumber: 1,
        events: [
          {
            id: "t3",
            type: "tuplet",
            ratio: { actual: 3, normal: 2 },
            unitDuration: 8,
            events: [
              { id: "a1", type: "note", duration: 8, hand: "right" },
              { id: "a2", type: "note", duration: 8, hand: "left" },
              { id: "a3", type: "note", duration: 8, hand: "right" },
            ],
          },
          {
            id: "t5",
            type: "tuplet",
            ratio: { actual: 5, normal: 4 },
            unitDuration: 16,
            events: [
              { id: "b1", type: "note", duration: 16, hand: "right" },
              { id: "b2", type: "note", duration: 16, hand: "left" },
              { id: "b3", type: "note", duration: 16, hand: "right" },
              { id: "b4", type: "note", duration: 16, hand: "left" },
              { id: "b5", type: "note", duration: 16, hand: "right" },
            ],
          },
        ],
      },
    ];

    const { drum } = compileDrumPlayback(makeStructure(120), bars);
    expect(drum.hits).toHaveLength(8);
    expect(drum.hits[0].offsetMs).toBeCloseTo(0, 1);
    expect(drum.hits[1].offsetMs).toBeCloseTo(500 / 3, 1);
    expect(drum.hits[2].offsetMs).toBeCloseTo(1000 / 3, 1);
    expect(drum.hits[3].offsetMs).toBeCloseTo(500, 1);
    expect(drum.hits[4].offsetMs).toBeCloseTo(600, 1);
    expect(drum.hits[5].offsetMs).toBeCloseTo(700, 1);
    expect(drum.hits[6].offsetMs).toBeCloseTo(800, 1);
    expect(drum.hits[7].offsetMs).toBeCloseTo(900, 1);
  });

  it("spans a gebundener 9er-Ruf across a quarter note plus an intervening 16th rest", () => {
    // At 120 BPM in 2/4: quarter = 500ms, 16th = 125ms -> landing note at 625ms
    const bars: ScoreBar[] = [
      {
        barNumber: 1,
        events: [
          {
            id: "n1",
            type: "note",
            duration: 4,
            hand: "left",
            countedRufToNext: { strokeCount: 9, tremoloSlashes: 3 },
          },
          { id: "r1", type: "rest", duration: 16 },
          { id: "n2", type: "note", duration: 16, hand: "right" },
          { id: "r2", type: "rest", duration: 8 },
        ],
      },
    ];

    const { drum } = compileDrumPlayback(makeStructure(120), bars);
    // Single-Einschlag 9er-Ruf (L -> R): 1 Einschlag + 8 tremolo + 1 Abschlag = 10 hits
    expect(drum.hits).toHaveLength(10);
    expect(drum.hits[0].offsetMs).toBeCloseTo(0, 1);
    // Last tremolo stroke falls past 500ms (inside the 16th rest span up to 625ms)
    expect(drum.hits[8].offsetMs).toBeGreaterThan(500);
    expect(drum.hits[8].offsetMs).toBeLessThan(625);
    expect(drum.hits[9].offsetMs).toBeCloseTo(625, 1);
  });

  it("schedules vorschlag, double-before, nachschlag, double-between, and double-after-opposing", () => {
    const bars: ScoreBar[] = [
      {
        barNumber: 1,
        events: [
          { id: "r0", type: "rest", duration: 8 },
          {
            id: "n1",
            type: "note",
            duration: 8,
            hand: "right",
            ghostBefore: { kind: "double-before", hand: "left" },
            ghostAfter: { kind: "double-after-opposing", hand: "left" },
          },
          {
            id: "n2",
            type: "note",
            duration: 4,
            hand: "left",
            ghostBefore: { kind: "vorschlag", hand: "right" },
            ghostAfter: { kind: "nachschlag", hand: "left" },
          },
        ],
      },
    ];

    const { drum } = compileDrumPlayback(makeStructure(120), bars);
    // At 120 BPM in 2/4: 1/32 = 62.5ms
    // n1 at 250ms: double-before (L at 125, L at 187.5) + main (R at 250) + double-after-opposing (L at 312.5, R at 375)
    // n2 at 500ms: vorschlag (R at 437.5) + main (L at 500) + nachschlag (L at 562.5)
    expect(drum.hits.map((h) => h.hand)).toEqual([
      "left",
      "left",
      "right",
      "left",
      "right",
      "right",
      "left",
      "left",
    ]);
    const thirtySecondMs = 62.5; // 120 BPM in 2/4
    expect(drum.hits.map((h) => h.offsetMs)).toEqual([
      250 - DOUBLE_BEFORE_FIRST_32NDS * thirtySecondMs,
      250 - DOUBLE_BEFORE_SECOND_32NDS * thirtySecondMs,
      250,
      250 + DOUBLE_AFTER_FIRST_32NDS * thirtySecondMs,
      250 + DOUBLE_AFTER_SECOND_32NDS * thirtySecondMs,
      500 - VORSCHLAG_32NDS * thirtySecondMs,
      500,
      500 + NACHSCHLAG_32NDS * thirtySecondMs,
    ]);
  });
});
