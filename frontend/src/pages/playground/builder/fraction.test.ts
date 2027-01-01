/*
 * (C) 2026. - Rafael Urben
 */

import { describe, expect, it } from "vitest";
import {
  addFrac,
  decomposeFractionToRests,
  durationToFraction,
  eqFrac,
  frac,
  subFrac,
  ZERO_FRAC,
} from "./fraction.ts";

describe("fraction math", () => {
  it("normalizes fractions and reduces by gcd", () => {
    expect(frac(2, 4)).toEqual({ num: 1, den: 2 });
    expect(frac(6, 8)).toEqual({ num: 3, den: 4 });
    expect(frac(0, 16)).toBe(ZERO_FRAC);
  });

  it("computes exact note & dotted durations as rational fractions", () => {
    expect(durationToFraction(1, false)).toEqual(frac(1, 1));
    expect(durationToFraction(1, true)).toEqual(frac(3, 2));
    expect(durationToFraction(4, true)).toEqual(frac(3, 8));
    expect(durationToFraction(32, false)).toEqual(frac(1, 32));
    expect(durationToFraction(32, true)).toEqual(frac(3, 64));
  });

  it("decomposes standard and odd-64th remainders into valid rests", () => {
    // 29/64 = 1/4 + 1/8 + 1/32 + dotted 1/32
    const rests = decomposeFractionToRests(frac(29, 64));
    expect(rests).not.toBeNull();
    const total = (rests ?? []).reduce(
      (acc, r) => addFrac(acc, durationToFraction(r.duration, r.dotted)),
      ZERO_FRAC,
    );
    expect(eqFrac(total, frac(29, 64))).toBe(true);
  });

  it("returns null for unrepresentable 1/64 remainder", () => {
    expect(decomposeFractionToRests(frac(1, 64))).toBeNull();
    expect(decomposeFractionToRests(subFrac(ZERO_FRAC, frac(1, 8)))).toBeNull();
  });
});
