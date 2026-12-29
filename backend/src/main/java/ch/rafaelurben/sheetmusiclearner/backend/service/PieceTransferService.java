/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceDto;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;

/** Service for exporting pieces to portable ZIP archives and importing them back. */
public interface PieceTransferService {

  record PieceExportResult(String filename, byte[] content) {}

  PieceExportResult exportPiece(User user, UUID pieceId);

  PieceDto importPiece(User user, MultipartFile file);
}
