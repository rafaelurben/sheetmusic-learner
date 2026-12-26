/*
 * (C) 2026. - Rafael Urben
 */

export type PieceStructureCommandType =
  | "SET_TOTAL_BARS"
  | "INSERT_BARS"
  | "DELETE_BARS"
  | "UPSERT_SECTION"
  | "REMOVE_SECTION"
  | "REORDER_SECTIONS"
  | "UPSERT_METER_CHANGE"
  | "REMOVE_METER_CHANGE"
  | "UPSERT_TEMPO_EVENT"
  | "REMOVE_TEMPO_EVENT"
  | "UPSERT_REPEAT_RULE"
  | "REMOVE_REPEAT_RULE"
  | "UPSERT_PAUSE_RULE"
  | "REMOVE_PAUSE_RULE";

export default interface PieceStructureCommandRequestDto {
  expectedVersion: number;
  commandType: PieceStructureCommandType;
  payload: Record<string, unknown>;
}
