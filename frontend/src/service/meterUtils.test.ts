/*
 * (C) 2026. - Rafael Urben
 */

import { describe, expect, it } from "vitest";
import {
  getBeatLevelAt,
  getBeatPatternPresets,
  getDefaultBeatPattern,
  getNextBeatLevel,
  isValidBeatPattern,
  resolveBeatPattern,
  setBeatLevelAt,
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
});
