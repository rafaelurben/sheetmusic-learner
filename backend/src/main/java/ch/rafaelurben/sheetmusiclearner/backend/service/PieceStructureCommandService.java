/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceStructureDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PieceStructureCommandRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import java.util.UUID;

public interface PieceStructureCommandService {

  PieceStructureDto applyCommand(
      User user, UUID pieceId, PieceStructureCommandRequestDto commandRequest);
}
