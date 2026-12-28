/*
 * (C) 2026. - Rafael Urben
 */

import { describe, expect, it } from "vitest";
import {
  formatDisplayBpm,
  getBeatLevelAt,
  getBeatPatternPresets,
  getDefaultBeatPattern,
  getDefaultBpmDisplayUnit,
  getNextBeatLevel,
  isValidBeatPattern,
  resolveBeatPattern,
  resolveBpmDisplayUnit,
  setBeatLevelAt,
  toDisplayBpm,
  toStoredBpm,
} from "@/service/meterUtils.ts";

describe("meterUtils", () => {
  it("resolves default and custom beat patterns", () => {
    expect(getDefaultBeatPattern(4)).toBe("Bxxx");
    expect(getDefaultBeatPattern(6)).toBe("Bxxxxx");
    expect(resolveBeatPattern(4, null)).toBe("Bxxx");
    expect(resolveBeatPattern(4, "BxXx")).toBe("BxXx");
    expect(resolveBeatPattern(4, "Bxx")).toBe("Bxxx");
    expect(resolveBeatPattern(4, "BxxZ")).toBe("Bxxx");
  });

  it("validates beat patterns and cycles beat levels", () => {
    expect(isValidBeatPattern("B--x--", 6)).toBe(true);
    expect(isValidBeatPattern("B--x-", 6)).toBe(false);
    expect(isValidBeatPattern("B--a--", 6)).toBe(false);

    expect(getNextBeatLevel("B")).toBe("X");
    expect(getNextBeatLevel("X")).toBe("x");
    expect(getNextBeatLevel("x")).toBe("-");
    expect(getNextBeatLevel("-")).toBe("B");

    expect(getBeatLevelAt("BxX-", 2)).toBe("X");
    expect(setBeatLevelAt("Bxxx", 2, "X")).toBe("BxXx");
  });

  it("provides curated presets for 4/4, 6/8, and fallback meters", () => {
    const presets44 = getBeatPatternPresets(4, 4);
    expect(presets44.map((p) => p.pattern)).toEqual([
      "B---",
      "B-x-",
      "Bxxx",
      "BxXx",
    ]);

    const presets68 = getBeatPatternPresets(6, 8);
    expect(presets68.map((p) => p.pattern)).toEqual([
      "B-----",
      "B--x--",
      "B-x-x-",
      "Bxxxxx",
      "BxxXxx",
      "BxXxXx",
    ]);

    const presets118 = getBeatPatternPresets(11, 8);
    expect(presets118.map((p) => p.pattern)).toEqual([
      "B----------",
      "Bxxxxxxxxxx",
    ]);
  });

  it("converts between stored denominator BPM and display BPM units accurately", () => {
    // 6/8 with dotted quarter: 180 eighth-note BPM == 60 dotted-quarter BPM
    expect(toDisplayBpm(180, 8, "DOTTED_QUARTER")).toBeCloseTo(60);
    expect(toStoredBpm(60, 8, "DOTTED_QUARTER")).toBeCloseTo(180);

    // 7/16 with quarter: 480 sixteenth-note BPM == 120 quarter-note BPM
    expect(toDisplayBpm(480, 16, "QUARTER")).toBeCloseTo(120);
    expect(toStoredBpm(120, 16, "QUARTER")).toBeCloseTo(480);

    // Default (null) matches denominator (factor = 1)
    expect(getDefaultBpmDisplayUnit(4)).toBe("QUARTER");
    expect(getDefaultBpmDisplayUnit(8)).toBe("EIGHTH");
    expect(getDefaultBpmDisplayUnit(5)).toBeNull();
    expect(resolveBpmDisplayUnit(6, null)).toBeNull();
    expect(resolveBpmDisplayUnit(8, null)).toBe("EIGHTH");
    expect(toDisplayBpm(120, 4, null)).toBeCloseTo(120);
    expect(toDisplayBpm(120, 5, null)).toBeCloseTo(120);

    expect(formatDisplayBpm(60.01)).toBe("60");
    expect(formatDisplayBpm(66.666)).toBe("66.7");
  });
});
