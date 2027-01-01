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
    expect(durationToFraction(64, false)).toEqual(frac(1, 64));
    expect(durationToFraction(64, true)).toEqual(frac(3, 128));
  });

  it("decomposes standard, 64th, and odd-128th remainders into valid rests", () => {
    // 29/64 = 1/4 + 1/8 + 1/32 + 1/64 + ...
    const rests = decomposeFractionToRests(frac(29, 64));
    expect(rests).not.toBeNull();
    const total = (rests ?? []).reduce(
      (acc, r) => addFrac(acc, durationToFraction(r.duration, r.dotted)),
      ZERO_FRAC,
    );
    expect(eqFrac(total, frac(29, 64))).toBe(true);

    // 1/64 is now a single 64th rest
    expect(decomposeFractionToRests(frac(1, 64))).toEqual([
      { duration: 64, dotted: false },
    ]);

    // 29/128 uses a dotted 64th (3/128) + undotted rests
    const rests128 = decomposeFractionToRests(frac(29, 128));
    expect(rests128).not.toBeNull();
    const total128 = (rests128 ?? []).reduce(
      (acc, r) => addFrac(acc, durationToFraction(r.duration, r.dotted)),
      ZERO_FRAC,
    );
    expect(eqFrac(total128, frac(29, 128))).toBe(true);
  });

  it("returns null for unrepresentable 1/128 remainder", () => {
    expect(decomposeFractionToRests(frac(1, 128))).toBeNull();
    expect(decomposeFractionToRests(subFrac(ZERO_FRAC, frac(1, 8)))).toBeNull();
  });
});
