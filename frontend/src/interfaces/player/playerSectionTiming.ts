/*
 * (C) 2026. - Rafael Urben
 */

export interface PlayerSectionTiming {
  offsetMs: number;
  durationMs: number;
  sectionId: string;
  sectionPosition: number;
  nextSectionId: string | null;
  nextSectionPosition: number | null;
  repeatIndex: number;
  repeatCount: number;
  willRepeat: boolean;
  willPauseAfter: boolean;
}
