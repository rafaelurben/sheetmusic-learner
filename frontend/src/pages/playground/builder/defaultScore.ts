/*
 * (C) 2026. - Rafael Urben
 */

import type { PieceStructureDto } from "@/api/generated/openapi";
import type { PlaygroundScoreState } from "./localStructureReducer.ts";
import { createEmptyBar } from "./scoreUtils.ts";

/**
 * Small pre-built 4-bar 2/4 Zündstoff example showcasing:
 * - Bar 1: Right/left hand alternation, Schlepp, automatic 16th/8th beaming
 * - Bar 2: Dotted 8th + 16th, Doublé, and a counted-start 7er-Ruf crossing into Bar 3
 * - Bar 3: Landing note from cross-bar 7er-Ruf, uncounted-start 5er-Ruf, 16th Notenpaket
 * - Bar 4: Quarter note with Schlepp + quarter rest
 */
export function createDefaultPlaygroundState(): PlaygroundScoreState {
  const structure: PieceStructureDto = {
    schemaVersion: 1,
    version: 1,
    totalBars: 4,
    meterChanges: [
      {
        id: "playground-meter-1",
        startBar: 1,
        numerator: 2,
        denominator: 4,
        beatPattern: null,
        bpmDisplayUnit: null,
      },
    ],
    tempoEvents: [
      {
        id: "playground-tempo-1",
        type: "SET",
        startBar: 1,
        startBeat: 1,
        endBar: null,
        endBeat: null,
        startBpm: null,
        targetBpm: 96,
        curve: null,
        label: null,
      },
    ],
    repeatRules: [],
    pauseRules: [],
    sections: [],
  };

  return {
    structure,
    bars: [
      {
        barNumber: 1,
        events: [
          {
            id: "ex-1-1",
            type: "note",
            duration: 8,
            hand: "right",
            ornament: { kind: "schlepp" },
          },
          {
            id: "ex-1-2",
            type: "note",
            duration: 16,
            hand: "left",
          },
          {
            id: "ex-1-3",
            type: "note",
            duration: 16,
            hand: "right",
          },
          {
            id: "ex-1-4",
            type: "note",
            duration: 8,
            hand: "left",
          },
          {
            id: "ex-1-5",
            type: "note",
            duration: 8,
            hand: "right",
          },
        ],
      },
      {
        barNumber: 2,
        events: [
          {
            id: "ex-2-1",
            type: "note",
            duration: 8,
            dotted: true,
            hand: "right",
            ornament: { kind: "double" },
          },
          {
            id: "ex-2-2",
            type: "note",
            duration: 16,
            hand: "left",
          },
          {
            id: "ex-2-3",
            type: "note",
            duration: 8,
            hand: "right",
          },
          {
            id: "ex-2-4",
            type: "note",
            duration: 8,
            hand: "left",
            countedRufToNext: {
              strokeCount: 7,
              tremoloSlashes: 2,
            },
          },
        ],
      },
      {
        barNumber: 3,
        events: [
          {
            id: "ex-3-1",
            type: "note",
            duration: 4,
            hand: "right",
          },
          {
            id: "ex-3-2",
            type: "note",
            duration: 8,
            hand: "left",
            uncountedRufBefore: {
              startHand: "right",
              strokeCount: 5,
              tremoloSlashes: 2,
            },
          },
          {
            id: "ex-3-3",
            type: "note",
            duration: 16,
            hand: "right",
          },
          {
            id: "ex-3-4",
            type: "note",
            duration: 16,
            hand: "left",
          },
        ],
      },
      {
        barNumber: 4,
        events: [
          {
            id: "ex-4-1",
            type: "note",
            duration: 4,
            hand: "right",
            ornament: { kind: "schlepp" },
          },
          {
            id: "ex-4-2",
            type: "rest",
            duration: 4,
          },
        ],
      },
    ],
  };
}

export function createBlankPlaygroundState(
  totalBars = 4,
  numerator = 2,
  denominator = 4,
  bpm = 100,
): PlaygroundScoreState {
  const structure: PieceStructureDto = {
    schemaVersion: 1,
    version: 1,
    totalBars,
    meterChanges: [
      {
        id: "playground-meter-1",
        startBar: 1,
        numerator,
        denominator,
        beatPattern: null,
        bpmDisplayUnit: null,
      },
    ],
    tempoEvents: [
      {
        id: "playground-tempo-1",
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

  return {
    structure,
    bars: Array.from({ length: totalBars }, (_, idx) =>
      createEmptyBar(idx + 1, numerator, denominator),
    ),
  };
}
