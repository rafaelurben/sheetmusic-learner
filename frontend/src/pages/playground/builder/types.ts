/*
 * (C) 2026. - Rafael Urben
 */

import type { Fraction } from "./fraction.ts";

export const BASE_DURATIONS = [1, 2, 4, 8, 16, 32, 64] as const;
export type BaseDuration = (typeof BASE_DURATIONS)[number];

export const TUPLET_ACTUALS = [3, 5, 6] as const;
export type TupletActual = (typeof TUPLET_ACTUALS)[number];

export interface TupletRatio {
  actual: TupletActual;
  normal: number; // 2 for triplet (3:2), 4 for quintuplet (5:4) & sextuplet (6:4)
}

/**
 * Right hand = above the single staff line.
 * Left hand = below the single staff line.
 */
export type Hand = "right" | "left";

/**
 * Zündstoff single-note ornaments:
 * - "schlepp": single quiet grace stroke (vertical line above notehead)
 * - "double": early quiet grace stroke + Schlepp (flag above notehead)
 */
export type NoteOrnament = { kind: "schlepp" } | { kind: "double" };

/**
 * Uncounted ghost note(s) placed before a main note:
 * - "vorschlag": single grace note (open Schlepp)
 * - "double-before": pack of two 16th ghost notes on opposite hand + Bindebogen from 1st ghost to main note
 */
export type GhostBeforeKind = "vorschlag" | "double-before";
export interface GhostBefore {
  kind: GhostBeforeKind;
  hand: Hand;
}

/**
 * Uncounted ghost note(s) placed after a main note:
 * - "double-between": pack of two 16th ghost notes between two notes (no Bindebogen)
 * - "nachschlag": single grace note after a note (played like a double hit)
 * - "double-after-opposing": pack of two alternating 16th ghost notes (e.g. R-L-R) + Bindebogen from main note to 2nd ghost
 */
export type GhostAfterKind =
  "double-between" | "nachschlag" | "double-after-opposing";
export interface GhostAfter {
  kind: GhostAfterKind;
  hand: Hand;
}

/**
 * An uncounted-start Ruf (e.g. 5er-, 7er-, 9er-Ruf) placed before a counted landing note.
 * Contributes 0 metric duration to the bar.
 */
export interface UncountedRuf {
  startHand: Hand;
  strokeCount: number; // odd number >= 3 (e.g. 5, 7, 9, 11, 15)
  tremoloSlashes: 2 | 3;
}

/**
 * A counted-start Ruf attached to a counted starting note with tremolo slashes,
 * connecting via Bindebogen to the immediately following counted note (including across barlines).
 */
export interface CountedRuf {
  strokeCount: number; // odd number >= 3 (e.g. 5, 7, 9, 11, 15)
  tremoloSlashes: 2 | 3;
}

export interface ScoreEvent {
  id: string;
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

export interface ScoreTuplet {
  id: string;
  type: "tuplet";
  ratio: TupletRatio;
  unitDuration: BaseDuration; // base note value of each slot (e.g. 8 for 8th triplet, 16 for 16th quintuplet)
  events: ScoreEvent[]; // child notes/rests whose written durations sum to actual / unitDuration
}

export type ScoreBarItem = ScoreEvent | ScoreTuplet;

export interface ScoreBar {
  barNumber: number; // 1-indexed, aligned with PieceStructureDto
  events: ScoreBarItem[];
}

export interface BuiltScore {
  schemaVersion: 1;
  bars: ScoreBar[];
}

export interface PositionedEvent {
  event: ScoreEvent;
  index: number; // flat index within the bar
  offset: Fraction; // actual bar-relative offset
  duration: Fraction; // actual sounding/visual duration
  writtenDuration: Fraction; // written duration (unscaled by tuplet ratio)
  endOffset: Fraction;
  tupletId?: string;
  tupletRatio?: TupletRatio;
  tupletUnitDuration?: BaseDuration;
}

export interface PositionedTuplet {
  tuplet: ScoreTuplet;
  itemIndex: number; // top-level index in ScoreBar.events
  offset: Fraction;
  duration: Fraction;
  endOffset: Fraction;
  startFlatIndex: number;
  endFlatIndex: number;
}

export interface BeamSegment {
  fromIndex: number; // index within PositionedEvent[]
  toIndex: number;
  beamLevel: 1 | 2 | 3 | 4;
}

export interface BeamStub {
  eventIndex: number;
  direction: "left" | "right";
  beamLevel: 2 | 3 | 4;
}

export interface BeamingGroup {
  eventIndices: number[];
  segments: BeamSegment[];
  stubs: BeamStub[];
}
