/*
 * (C) 2026. - Rafael Urben
 */

export interface PlayerSectionState {
  sectionId: string;
  sectionPosition: number;
  nextSectionId: string | null;
  nextSectionPosition: number | null;
  startTimeMs: number;
  initialDelayMs: number;
  durationMs: number;
  repeatIndex: number;
  repeatCount: number;
  willRepeat: boolean;
  willPauseAfter: boolean;
}
