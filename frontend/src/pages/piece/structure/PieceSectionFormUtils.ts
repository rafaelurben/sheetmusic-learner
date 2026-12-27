/*
 * (C) 2026. - Rafael Urben
 */

import { toast } from "sonner";

export interface SectionFormState {
  position: number;
  name: string;
  startBar: number | null;
  endBar: number | null;
  scoreSheetId: string;
  posX1: number;
  posY1: number;
  posX2: number;
  posY2: number;
}

export const UNASSIGNED_SCORE_SHEET_VALUE = "__none__";

export interface UpsertSectionCommandPayload {
  id?: string;
  position: number;
  name: string;
  startBar: number;
  endBar: number;
  scoreSheetId: string | null;
  posX1: number;
  posY1: number;
  posX2: number;
  posY2: number;
}

export function buildSectionPayloadFromForm(
  form: SectionFormState,
  id?: string,
): UpsertSectionCommandPayload | null {
  if (
    !form.name.trim() ||
    !form.startBar ||
    !form.endBar ||
    form.startBar < 1 ||
    form.endBar < form.startBar
  ) {
    toast.error(
      "Name and a valid bar range (startBar <= endBar) are required.",
    );
    return null;
  }

  return {
    ...(id ? { id } : {}),
    position: form.position,
    name: form.name.trim(),
    startBar: form.startBar,
    endBar: form.endBar,
    scoreSheetId:
      form.scoreSheetId === UNASSIGNED_SCORE_SHEET_VALUE
        ? null
        : form.scoreSheetId,
    posX1: form.posX1,
    posY1: form.posY1,
    posX2: form.posX2,
    posY2: form.posY2,
  };
}
