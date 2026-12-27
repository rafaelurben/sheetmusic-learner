/*
 * (C) 2026. - Rafael Urben
 */
import type { PieceStructureDto } from "@/api/generated/openapi";

export default interface StructureUpdatedPayload {
  structure: PieceStructureDto;
}
