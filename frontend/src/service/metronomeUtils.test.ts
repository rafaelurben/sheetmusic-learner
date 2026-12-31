/*
 * (C) 2026. - Rafael Urben
 */

import { describe, expect, it } from "vitest";
import type { PieceStructureDto } from "@/api/generated/openapi";
import {
  applyTempoCurve,
  compilePlaybackTimeline,
  createRampPreviewPlaylist,
  evaluateBpmAt,
  resolveSectionLookahead,
  unrollPlaybackBars,
} from "@/service/metronomeUtils.ts";

function createBaseStructure(
  overrides: Partial<PieceStructureDto> = {},
): PieceStructureDto {
  return {
    schemaVersion: 1,
    version: 0,
    totalBars: 8,
    meterChanges: [{ id: "m1", startBar: 1, numerator: 4, denominator: 4 }],
    tempoEvents: [
      {
        id: "t1",
        type: "SET",
        startBar: 1,
        startBeat: 1,
        targetBpm: 120,
      },
    ],
    repeatRules: [],
    pauseRules: [],
    sections: [
      {
        id: "s1",
        position: 0,
        name: "Line 1",
        startBar: 1,
        endBar: 4,
        scoreSheetId: null,
        posX1: 0,
        posY1: 0,
        posX2: 1,
        posY2: 0.5,
      },
      {
        id: "s2",
        position: 1,
        name: "Line 2",
        startBar: 5,
        endBar: 8,
        scoreSheetId: null,
        posX1: 0,
        posY1: 0.5,
        posX2: 1,
        posY2: 1,
      },
    ],
    ...overrides,
  };
}

describe("metronomeUtils", () => {
  it("evaluates all 5 tempo curve templates accurately", () => {
    expect(applyTempoCurve("LINEAR", 100, 200, 0.5)).toBeCloseTo(150);
    expect(applyTempoCurve("EASE_IN", 100, 200, 0.5)).toBeCloseTo(125);
    expect(applyTempoCurve("EASE_OUT", 100, 200, 0.5)).toBeCloseTo(175);
    expect(applyTempoCurve("EASE_IN_OUT", 100, 200, 0.5)).toBeCloseTo(150);
    expect(applyTempoCurve("EASE_IN_OUT", 100, 200, 0.25)).toBeCloseTo(115.625);
    expect(applyTempoCurve("EXPONENTIAL", 100, 200, 0.5)).toBeCloseTo(
      Math.SQRT2 * 100,
    );
  });

  it("unrolls multi-section and nested repeats and respects pause rules", () => {
    const structure = createBaseStructure({
      totalBars: 6,
      repeatRules: [
        { id: "r-outer", startBar: 1, endBar: 4, repeatCount: 2, voltas: [] },
        { id: "r-inner", startBar: 2, endBar: 3, repeatCount: 2, voltas: [] },
      ],
      pauseRules: [{ id: "p1", afterBar: 4, onPass: 2 }],
    });

    const { bars, stoppedAfterBar } = unrollPlaybackBars(structure, 1);
    expect(bars.map((b) => b.bar)).toEqual([
      1, 2, 3, 2, 3, 4, 1, 2, 3, 2, 3, 4,
    ]);
    expect(stoppedAfterBar).toBe(4);
  });

  it("unrolls 1st and 2nd ending voltas correctly", () => {
    const structure = createBaseStructure({
      totalBars: 8,
      repeatRules: [
        {
          id: "r1",
          startBar: 1,
          endBar: 6,
          repeatCount: 2,
          voltas: [
            { id: "v1", passes: [1], startBar: 3, endBar: 4 },
            { id: "v2", passes: [2], startBar: 5, endBar: 6 },
          ],
        },
      ],
    });

    const { bars } = unrollPlaybackBars(structure, 1);
    expect(bars.map((b) => b.bar)).toEqual([1, 2, 3, 4, 1, 2, 5, 6, 7, 8]);
  });

  it("supports shared 1./2. endings, 1st-only skip, and mid-volta start", () => {
    const sharedStructure = createBaseStructure({
      totalBars: 6,
      repeatRules: [
        {
          id: "r1",
          startBar: 1,
          endBar: 5,
          repeatCount: 3,
          voltas: [
            { id: "v12", passes: [1, 2], startBar: 3, endBar: 3 },
            { id: "v3", passes: [3], startBar: 4, endBar: 5 },
          ],
        },
      ],
    });
    expect(
      unrollPlaybackBars(sharedStructure, 1).bars.map((b) => b.bar),
    ).toEqual([1, 2, 3, 1, 2, 3, 1, 2, 4, 5, 6]);

    // Starting playback directly on bar 4 (inside 3rd ending) plays bars 4, 5, 6 without skipping
    expect(
      unrollPlaybackBars(sharedStructure, 4).bars.map((b) => b.bar),
    ).toEqual([4, 5, 6]);

    // 1st-ending-only skip
    const skipStructure = createBaseStructure({
      totalBars: 5,
      repeatRules: [
        {
          id: "r2",
          startBar: 1,
          endBar: 4,
          repeatCount: 2,
          voltas: [{ id: "v1", passes: [1], startBar: 3, endBar: 4 }],
        },
      ],
    });
    expect(unrollPlaybackBars(skipStructure, 1).bars.map((b) => b.bar)).toEqual(
      [1, 2, 3, 4, 1, 2, 5],
    );
  });

  it("evaluates sub-bar non-linear accelerandi and inherits current BPM", () => {
    const structure = createBaseStructure({
      totalBars: 4,
      tempoEvents: [
        { id: "t1", type: "SET", startBar: 1, startBeat: 1, targetBpm: 100 },
        {
          id: "t2",
          type: "RAMP",
          startBar: 2,
          startBeat: 3, // halfway through bar 2 (4/4)
          endBar: 3,
          endBeat: 3, // 4 beats total
          targetBpm: 140,
          curve: "EASE_IN",
        },
        { id: "t3", type: "SET", startBar: 4, startBeat: 1, targetBpm: 100 },
      ],
    });

    // Before ramp
    expect(
      evaluateBpmAt(2, 2.5, structure.meterChanges, structure.tempoEvents),
    ).toBe(100);
    // Midpoint of ramp (bar 3 beat 1 = 2 beats into 4-beat ramp -> u = 0.5 -> EASE_IN = 100 + 40 * 0.25 = 110)
    expect(
      evaluateBpmAt(3, 1.0, structure.meterChanges, structure.tempoEvents),
    ).toBeCloseTo(110);
    // After ramp, before a tempo
    expect(
      evaluateBpmAt(3, 3.5, structure.meterChanges, structure.tempoEvents),
    ).toBe(140);
    // After a tempo
    expect(
      evaluateBpmAt(4, 1.5, structure.meterChanges, structure.tempoEvents),
    ).toBe(100);
  });

  it("compiles playlist, count-in, and section timings across multi-section repeats", () => {
    const structure = createBaseStructure({
      repeatRules: [
        { id: "r1", startBar: 1, endBar: 8, repeatCount: 2, voltas: [] },
      ],
    });

    const compiled = compilePlaybackTimeline(structure, 1, 1, true);
    // 4 count-in beats + 8 bars * 4 beats * 2 passes = 68 beats
    expect(compiled.playlist).toHaveLength(68);
    expect(compiled.countInDurationMs).toBeCloseTo(2000);
    // 4 section passes: Line 1 (pass 0), Line 2 (pass 0), Line 1 (pass 1), Line 2 (pass 1)
    expect(compiled.sectionTimings).toHaveLength(4);
    expect(compiled.sectionTimings[0].sectionId).toBe("s1");
    expect(compiled.sectionTimings[1].sectionId).toBe("s2");
    expect(compiled.sectionTimings[2].sectionId).toBe("s1");
    expect(compiled.sectionTimings[2].repeatIndex).toBe(1);
    expect(compiled.sectionTimings[3].willRepeat).toBe(false);
  });

  it("combines contiguous bars including intra-section repeats into one section timing", () => {
    const structure = createBaseStructure({
      repeatRules: [
        { id: "r-intra", startBar: 2, endBar: 3, repeatCount: 2, voltas: [] },
      ],
    });

    const compiled = compilePlaybackTimeline(structure, 1, 1, false);
    // Line 1 plays bars 1, 2, 3, 2, 3, 4 (6 bars = 24 beats = 12000ms at 120 BPM)
    // Line 2 plays bars 5, 6, 7, 8 (4 bars = 16 beats = 8000ms)
    expect(compiled.sectionTimings).toHaveLength(2);
    expect(compiled.sectionTimings[0].sectionId).toBe("s1");
    expect(compiled.sectionTimings[0].durationMs).toBeCloseTo(12_000);
    expect(compiled.sectionTimings[1].sectionId).toBe("s2");
    expect(compiled.sectionTimings[1].offsetMs).toBeCloseTo(12_000);
    expect(compiled.sectionTimings[1].durationMs).toBeCloseTo(8_000);
  });

  it("builds a ramp preview playlist with 1-bar count-in and trailing bar", () => {
    const structure = createBaseStructure({
      totalBars: 6,
      tempoEvents: [
        { id: "t1", type: "SET", startBar: 1, startBeat: 1, targetBpm: 120 },
        {
          id: "t2",
          type: "RAMP",
          startBar: 2,
          startBeat: 1,
          endBar: 3,
          endBeat: 1,
          targetBpm: 160,
          curve: "LINEAR",
        },
      ],
    });

    const preview = createRampPreviewPlaylist(
      structure,
      structure.tempoEvents[1],
      1,
    );
    // 1 bar count-in (4) + bars 2, 3, 4 (12) = 16 beats
    expect(preview).toHaveLength(16);
    // Beats should accelerate (durations decrease)
    expect(preview[4].duration).toBeGreaterThan(preview[7].duration);
  });

  it("compiles custom beat patterns with accents, silence, and matching count-in", () => {
    const structure = createBaseStructure({
      totalBars: 1,
      meterChanges: [
        {
          id: "m1",
          startBar: 1,
          numerator: 6,
          denominator: 8,
          beatPattern: "BxxX--",
        },
      ],
      sections: [],
    });

    const compiled = compilePlaybackTimeline(structure, 1, 1, true);
    // 6 count-in beats + 6 bar beats
    expect(compiled.playlist).toHaveLength(12);

    // Count-in follows pattern: B(2), x(0.5), x(0.5), X(1), -(null), -(null)
    expect(compiled.playlist.slice(0, 6).map((p) => [p.sound, p.gain])).toEqual(
      [
        ["metronome", 2],
        ["metronome", 0.5],
        ["metronome", 0.5],
        ["metronome", 1],
        [null, 0],
        [null, 0],
      ],
    );

    // Main bar follows pattern: B(high,1), x(low,0.5), x(low,0.5), X(low,1), -(null), -(null)
    expect(
      compiled.playlist.slice(6, 12).map((p) => [p.sound, p.gain]),
    ).toEqual([
      ["metronomeHigh", 1],
      ["metronomeLow", 0.5],
      ["metronomeLow", 0.5],
      ["metronomeLow", 1],
      [null, 0],
      [null, 0],
    ]);
    expect(compiled.beatTimings[9].beatLevel).toBe("X");
    expect(compiled.beatTimings[10].beatLevel).toBe("-");
  });

  it("falls back to clicking beat 1 on count-in when pattern is completely silent", () => {
    const structure = createBaseStructure({
      totalBars: 1,
      meterChanges: [
        {
          id: "m1",
          startBar: 1,
          numerator: 4,
          denominator: 4,
          beatPattern: "----",
        },
      ],
      sections: [],
    });

    const compiled = compilePlaybackTimeline(structure, 1, 1, true);
    expect(compiled.playlist.slice(0, 4).map((p) => p.sound)).toEqual([
      "metronome",
      null,
      null,
      null,
    ]);
    expect(compiled.playlist.slice(4, 8).map((p) => p.sound)).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it("computes playback-aware nextSectionId across multi-section repeats, self-repeats, and end of piece", () => {
    const structure = createBaseStructure({
      repeatRules: [
        { id: "r1", startBar: 1, endBar: 8, repeatCount: 2, voltas: [] },
      ],
    });

    const compiled = compilePlaybackTimeline(structure, 1, 1, false);
    // Passes: s1 (p0) -> s2 (p0) -> s1 (p1) -> s2 (p1) -> end
    expect(compiled.sectionTimings.map((t) => t.nextSectionId)).toEqual([
      "s2",
      "s1",
      "s2",
      null,
    ]);

    // Full-section self-repeat: s1 repeats twice, then s2
    const selfRepeatStructure = createBaseStructure({
      repeatRules: [
        { id: "r-self", startBar: 1, endBar: 4, repeatCount: 2, voltas: [] },
      ],
    });
    const selfCompiled = compilePlaybackTimeline(
      selfRepeatStructure,
      1,
      1,
      false,
    );
    expect(selfCompiled.sectionTimings).toHaveLength(3);
    expect(selfCompiled.sectionTimings[0].sectionId).toBe("s1");
    expect(selfCompiled.sectionTimings[0].willRepeat).toBe(true);
    // Next distinct section is s2 (never duplicates s1)
    expect(selfCompiled.sectionTimings[0].nextSectionId).toBe("s2");
    expect(selfCompiled.sectionTimings[1].sectionId).toBe("s1");
    expect(selfCompiled.sectionTimings[1].willRepeat).toBe(false);
    expect(selfCompiled.sectionTimings[1].nextSectionId).toBe("s2");
    expect(selfCompiled.sectionTimings[2].sectionId).toBe("s2");
    expect(selfCompiled.sectionTimings[2].nextSectionId).toBeNull();
  });

  it("sets willPauseAfter and resolves next distinct section across pause rules (including mid-section)", () => {
    // Pause at end of s1 (bar 4)
    const endPause = createBaseStructure({
      pauseRules: [{ id: "p1", afterBar: 4 }],
    });
    const compiledEnd = compilePlaybackTimeline(endPause, 1, 1, false);
    expect(compiledEnd.sectionTimings).toHaveLength(1);
    expect(compiledEnd.sectionTimings[0].sectionId).toBe("s1");
    expect(compiledEnd.sectionTimings[0].willPauseAfter).toBe(true);
    expect(compiledEnd.sectionTimings[0].nextSectionId).toBe("s2");

    // Mid-section pause inside s1 (after bar 2) -> still shows s2 as next distinct section
    const midPause = createBaseStructure({
      pauseRules: [{ id: "p2", afterBar: 2 }],
    });
    const compiledMid = compilePlaybackTimeline(midPause, 1, 1, false);
    expect(compiledMid.sectionTimings).toHaveLength(1);
    expect(compiledMid.sectionTimings[0].sectionId).toBe("s1");
    expect(compiledMid.sectionTimings[0].willPauseAfter).toBe(true);
    expect(compiledMid.sectionTimings[0].nextSectionId).toBe("s2");

    // Idle lookahead matches playback lookahead
    expect(resolveSectionLookahead(midPause, 1)).toEqual({
      currentSectionId: "s1",
      nextSectionId: "s2",
      willRepeat: false,
      willPauseAfter: true,
    });
  });

  it("does not split section timing or show repeat indicator for intra-section repeats like [1,4] and [5,8] inside [1,8]", () => {
    const structure = createBaseStructure({
      totalBars: 8,
      repeatRules: [
        { id: "r1", startBar: 1, endBar: 4, repeatCount: 2, voltas: [] },
        { id: "r2", startBar: 5, endBar: 8, repeatCount: 2, voltas: [] },
      ],
      sections: [
        {
          id: "s-full",
          position: 0,
          name: "Full 8-bar section",
          startBar: 1,
          endBar: 8,
          scoreSheetId: "sheet-1",
          posX1: 0,
          posY1: 0,
          posX2: 1,
          posY2: 1,
        },
      ],
    });

    const compiled = compilePlaybackTimeline(structure, 1, 1, false);
    // 16 played bars total (4*2 + 4*2), all merged into a single section timing
    expect(compiled.sectionTimings).toHaveLength(1);
    expect(compiled.sectionTimings[0].sectionId).toBe("s-full");
    expect(compiled.sectionTimings[0].willRepeat).toBe(false);
    expect(compiled.sectionTimings[0].durationMs).toBeCloseTo(16 * 4 * 500);
  });
});
