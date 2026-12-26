/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import tools.jackson.databind.JsonNode;

public record PieceStructureCommandRequestDto(
    @NotNull @Min(0) Integer expectedVersion,
    @NotNull PieceStructureCommandType commandType,
    @NotNull JsonNode payload) {}
