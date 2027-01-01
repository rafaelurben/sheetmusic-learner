/*
 * (C) 2026. - Rafael Urben
 */

import type { BaseDuration, TupletActual, TupletRatio } from "./types.ts";

export interface Fraction {
  readonly num: number;
  readonly den: number;
}

export const ZERO_FRAC: Fraction = Object.freeze({ num: 0, den: 1 });

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function frac(num: number, den = 1): Fraction {
  if (!Number.isInteger(num) || !Number.isInteger(den) || den === 0) {
    throw new Error(`Invalid fraction: ${String(num)}/${String(den)}`);
  }
  if (num === 0) {
    return ZERO_FRAC;
  }
  const sign = den < 0 ? -1 : 1;
  const g = gcd(num, den);
  return {
    num: (sign * num) / g,
    den: (sign * den) / g,
  };
}

export function addFrac(a: Fraction, b: Fraction): Fraction {
  return frac(a.num * b.den + b.num * a.den, a.den * b.den);
}

export function subFrac(a: Fraction, b: Fraction): Fraction {
  return frac(a.num * b.den - b.num * a.den, a.den * b.den);
}

export function mulFrac(a: Fraction, b: Fraction): Fraction {
  return frac(a.num * b.num, a.den * b.den);
}

export function divFrac(a: Fraction, b: Fraction): Fraction {
  return frac(a.num * b.den, a.den * b.num);
}

export function cmpFrac(a: Fraction, b: Fraction): number {
  return a.num * b.den - b.num * a.den;
}

export function eqFrac(a: Fraction, b: Fraction): boolean {
  return a.num === b.num && a.den === b.den;
}

export function ltFrac(a: Fraction, b: Fraction): boolean {
  return cmpFrac(a, b) < 0;
}

export function lteFrac(a: Fraction, b: Fraction): boolean {
  return cmpFrac(a, b) <= 0;
}

export function gtFrac(a: Fraction, b: Fraction): boolean {
  return cmpFrac(a, b) > 0;
}

export function gteFrac(a: Fraction, b: Fraction): boolean {
  return cmpFrac(a, b) >= 0;
}

export function fracToNumber(f: Fraction): number {
  return f.num / f.den;
}

export function durationToFraction(
  duration: BaseDuration,
  dotted = false,
): Fraction {
  const base = frac(1, duration);
  return dotted ? mulFrac(base, frac(3, 2)) : base;
}

export function barDurationFraction(
  numerator: number,
  denominator: number,
): Fraction {
  return frac(numerator, denominator);
}

export function tupletRatioFor(actual: TupletActual): TupletRatio {
  return actual === 3 ? { actual: 3, normal: 2 } : { actual, normal: 4 };
}

/**
 * Actual metric span occupied by a tuplet in the bar (normal / unitDuration).
 * e.g. 8th triplet (3:2, unit 8) -> 2/8 = 1/4; 16th quintuplet (5:4, unit 16) -> 4/16 = 1/4.
 */
export function tupletSpanFraction(
  ratio: TupletRatio,
  unitDuration: BaseDuration,
): Fraction {
  return frac(ratio.normal, unitDuration);
}

/**
 * Total written duration of children inside a tuplet (actual / unitDuration).
 * e.g. 8th triplet -> 3/8; 16th quintuplet -> 5/16; 16th sextuplet -> 6/16 = 3/8.
 */
export function tupletWrittenTotalFraction(
  ratio: TupletRatio,
  unitDuration: BaseDuration,
): Fraction {
  return frac(ratio.actual, unitDuration);
}

/**
 * Scales a child's written duration by the tuplet ratio (normal / actual) to get actual metric time.
 */
export function scaleDurationByTuplet(
  writtenDuration: Fraction,
  ratio: TupletRatio,
): Fraction {
  return mulFrac(writtenDuration, frac(ratio.normal, ratio.actual));
}

const UNDOTTED_REST_UNITS: { duration: BaseDuration; value: Fraction }[] = [
  { duration: 1, value: frac(1, 1) },
  { duration: 2, value: frac(1, 2) },
  { duration: 4, value: frac(1, 4) },
  { duration: 8, value: frac(1, 8) },
  { duration: 16, value: frac(1, 16) },
  { duration: 32, value: frac(1, 32) },
  { duration: 64, value: frac(1, 64) },
];

const ALL_REST_UNITS: {
  duration: BaseDuration;
  dotted: boolean;
  value: Fraction;
}[] = [
  { duration: 1, dotted: true, value: frac(3, 2) },
  { duration: 1, dotted: false, value: frac(1, 1) },
  { duration: 2, dotted: true, value: frac(3, 4) },
  { duration: 2, dotted: false, value: frac(1, 2) },
  { duration: 4, dotted: true, value: frac(3, 8) },
  { duration: 4, dotted: false, value: frac(1, 4) },
  { duration: 8, dotted: true, value: frac(3, 16) },
  { duration: 8, dotted: false, value: frac(1, 8) },
  { duration: 16, dotted: true, value: frac(3, 32) },
  { duration: 16, dotted: false, value: frac(1, 16) },
  { duration: 32, dotted: true, value: frac(3, 64) },
  { duration: 32, dotted: false, value: frac(1, 32) },
  { duration: 64, dotted: true, value: frac(3, 128) },
  { duration: 64, dotted: false, value: frac(1, 64) },
];

export interface DecomposedRest {
  duration: BaseDuration;
  dotted: boolean;
}

/**
 * Decomposes an exact rational duration into valid rest values (1..64, optionally dotted).
 * Returns null if the duration cannot be represented cleanly (e.g. negative or 1/128).
 */
export function decomposeFractionToRests(
  target: Fraction,
): DecomposedRest[] | null {
  if (ltFrac(target, ZERO_FRAC)) {
    return null;
  }
  if (eqFrac(target, ZERO_FRAC)) {
    return [];
  }

  // Exact single-rest match (prefer clean undotted or dotted rest)
  for (const unit of ALL_REST_UNITS) {
    if (eqFrac(target, unit.value)) {
      return [{ duration: unit.duration, dotted: unit.dotted }];
    }
  }

  // Check if target is a multiple of 1/128
  if (128 % target.den !== 0) {
    return null;
  }
  const oneTwentyEighths = target.num * (128 / target.den);
  if (oneTwentyEighths === 1) {
    // 1/128 cannot be represented with 64th / dotted-64th rests
    return null;
  }

  let rem = target;
  const trailing: DecomposedRest[] = [];

  // If odd number of 1/128ths (>= 3), reserve one dotted 64th (3/128) so remainder is even
  if (oneTwentyEighths % 2 === 1) {
    const dotted64 = frac(3, 128);
    rem = subFrac(rem, dotted64);
    trailing.push({ duration: 64, dotted: true });
  }

  const result: DecomposedRest[] = [];
  for (const unit of UNDOTTED_REST_UNITS) {
    while (gteFrac(rem, unit.value)) {
      result.push({ duration: unit.duration, dotted: false });
      rem = subFrac(rem, unit.value);
    }
  }

  if (!eqFrac(rem, ZERO_FRAC)) {
    return null;
  }

  return [...result, ...trailing];
}
