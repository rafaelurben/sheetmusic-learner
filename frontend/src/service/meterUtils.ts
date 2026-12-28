/*
 * (C) 2026. - Rafael Urben
 */

export type BeatLevel = "B" | "X" | "x" | "-";

export const BEAT_LEVEL_CYCLE: readonly BeatLevel[] = ["B", "X", "x", "-"];

const BEAT_PATTERN_REGEX = /^[BXx-]+$/;

export type BeatPatternPresetLabelKey =
  | "structure.meter.presets.barOnly"
  | "structure.meter.presets.halves"
  | "structure.meter.presets.quarters"
  | "structure.meter.presets.quartersAccentedHalves"
  | "structure.meter.presets.dottedQuarters"
  | "structure.meter.presets.eighths"
  | "structure.meter.presets.eighthsAccentedDottedQuarters"
  | "structure.meter.presets.eighthsAccentedQuarters"
  | "structure.meter.presets.group32"
  | "structure.meter.presets.group23"
  | "structure.meter.presets.group223"
  | "structure.meter.presets.group322"
  | "structure.meter.presets.allBeats";

export interface BeatPatternPreset {
  id: string;
  pattern: string;
  labelKey: BeatPatternPresetLabelKey;
}

export function getNextBeatLevel(level: BeatLevel): BeatLevel {
  const index = BEAT_LEVEL_CYCLE.indexOf(level);
  return BEAT_LEVEL_CYCLE[(index + 1) % BEAT_LEVEL_CYCLE.length];
}

export function getDefaultBeatPattern(numerator: number): string {
  if (numerator <= 0) {
    return "";
  }
  return `B${"x".repeat(numerator - 1)}`;
}

export function isValidBeatPattern(
  pattern: string | null | undefined,
  numerator: number,
): pattern is string {
  return (
    typeof pattern === "string" &&
    pattern.length === numerator &&
    BEAT_PATTERN_REGEX.test(pattern)
  );
}

export function resolveBeatPattern(
  numerator: number,
  beatPattern?: string | null,
): string {
  if (isValidBeatPattern(beatPattern, numerator)) {
    return beatPattern;
  }
  return getDefaultBeatPattern(numerator);
}

export function getBeatLevelAt(pattern: string, index: number): BeatLevel {
  const ch = pattern[index];
  if (ch === "B" || ch === "X" || ch === "x" || ch === "-") {
    return ch;
  }
  return index === 0 ? "B" : "x";
}

export function setBeatLevelAt(
  pattern: string,
  index: number,
  level: BeatLevel,
): string {
  if (index < 0 || index >= pattern.length) {
    return pattern;
  }
  return pattern.slice(0, index) + level + pattern.slice(index + 1);
}

export function getBeatPatternPresets(
  numerator: number,
  denominator: number,
): BeatPatternPreset[] {
  if (numerator <= 0) {
    return [];
  }

  const key = `${numerator}/${denominator}`;
  switch (key) {
    case "4/4":
      return [
        {
          id: "barOnly",
          pattern: "B---",
          labelKey: "structure.meter.presets.barOnly",
        },
        {
          id: "halves",
          pattern: "B-x-",
          labelKey: "structure.meter.presets.halves",
        },
        {
          id: "quarters",
          pattern: "Bxxx",
          labelKey: "structure.meter.presets.quarters",
        },
        {
          id: "quartersAccentedHalves",
          pattern: "BxXx",
          labelKey: "structure.meter.presets.quartersAccentedHalves",
        },
      ];
    case "3/4":
      return [
        {
          id: "barOnly",
          pattern: "B--",
          labelKey: "structure.meter.presets.barOnly",
        },
        {
          id: "quarters",
          pattern: "Bxx",
          labelKey: "structure.meter.presets.quarters",
        },
      ];
    case "2/4":
      return [
        {
          id: "barOnly",
          pattern: "B-",
          labelKey: "structure.meter.presets.barOnly",
        },
        {
          id: "quarters",
          pattern: "Bx",
          labelKey: "structure.meter.presets.quarters",
        },
      ];
    case "2/2":
      return [
        {
          id: "barOnly",
          pattern: "B-",
          labelKey: "structure.meter.presets.barOnly",
        },
        {
          id: "halves",
          pattern: "Bx",
          labelKey: "structure.meter.presets.halves",
        },
      ];
    case "6/8":
      return [
        {
          id: "barOnly",
          pattern: "B-----",
          labelKey: "structure.meter.presets.barOnly",
        },
        {
          id: "dottedQuarters",
          pattern: "B--x--",
          labelKey: "structure.meter.presets.dottedQuarters",
        },
        {
          id: "quarters",
          pattern: "B-x-x-",
          labelKey: "structure.meter.presets.quarters",
        },
        {
          id: "eighths",
          pattern: "Bxxxxx",
          labelKey: "structure.meter.presets.eighths",
        },
        {
          id: "eighthsAccentedDottedQuarters",
          pattern: "BxxXxx",
          labelKey: "structure.meter.presets.eighthsAccentedDottedQuarters",
        },
        {
          id: "eighthsAccentedQuarters",
          pattern: "BxXxXx",
          labelKey: "structure.meter.presets.eighthsAccentedQuarters",
        },
      ];
    case "3/8":
      return [
        {
          id: "barOnly",
          pattern: "B--",
          labelKey: "structure.meter.presets.barOnly",
        },
        {
          id: "eighths",
          pattern: "Bxx",
          labelKey: "structure.meter.presets.eighths",
        },
      ];
    case "9/8":
      return [
        {
          id: "barOnly",
          pattern: "B--------",
          labelKey: "structure.meter.presets.barOnly",
        },
        {
          id: "dottedQuarters",
          pattern: "B--x--x--",
          labelKey: "structure.meter.presets.dottedQuarters",
        },
        {
          id: "eighths",
          pattern: "Bxxxxxxxx",
          labelKey: "structure.meter.presets.eighths",
        },
        {
          id: "eighthsAccentedDottedQuarters",
          pattern: "BxxXxxXxx",
          labelKey: "structure.meter.presets.eighthsAccentedDottedQuarters",
        },
      ];
    case "12/8":
      return [
        {
          id: "barOnly",
          pattern: "B-----------",
          labelKey: "structure.meter.presets.barOnly",
        },
        {
          id: "dottedQuarters",
          pattern: "B--x--x--x--",
          labelKey: "structure.meter.presets.dottedQuarters",
        },
        {
          id: "eighths",
          pattern: "Bxxxxxxxxxxx",
          labelKey: "structure.meter.presets.eighths",
        },
        {
          id: "eighthsAccentedDottedQuarters",
          pattern: "BxxXxxXxxXxx",
          labelKey: "structure.meter.presets.eighthsAccentedDottedQuarters",
        },
      ];
    case "5/4":
      return [
        {
          id: "barOnly",
          pattern: "B----",
          labelKey: "structure.meter.presets.barOnly",
        },
        {
          id: "quarters",
          pattern: "Bxxxx",
          labelKey: "structure.meter.presets.quarters",
        },
        {
          id: "group32",
          pattern: "BxxXx",
          labelKey: "structure.meter.presets.group32",
        },
        {
          id: "group23",
          pattern: "BxXxx",
          labelKey: "structure.meter.presets.group23",
        },
      ];
    case "7/8":
      return [
        {
          id: "barOnly",
          pattern: "B------",
          labelKey: "structure.meter.presets.barOnly",
        },
        {
          id: "eighths",
          pattern: "Bxxxxxx",
          labelKey: "structure.meter.presets.eighths",
        },
        {
          id: "group223",
          pattern: "BxXxXxx",
          labelKey: "structure.meter.presets.group223",
        },
        {
          id: "group322",
          pattern: "BxxXxXx",
          labelKey: "structure.meter.presets.group322",
        },
      ];
    default:
      if (numerator === 1) {
        return [
          {
            id: "barOnly",
            pattern: "B",
            labelKey: "structure.meter.presets.barOnly",
          },
        ];
      }
      return [
        {
          id: "barOnly",
          pattern: `B${"-".repeat(numerator - 1)}`,
          labelKey: "structure.meter.presets.barOnly",
        },
        {
          id: "allBeats",
          pattern: getDefaultBeatPattern(numerator),
          labelKey: "structure.meter.presets.allBeats",
        },
      ];
  }
}
