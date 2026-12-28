/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.sync.controller;

import ch.rafaelurben.sheetmusiclearner.backend.api.controller.PiecesApi;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceCreateRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceHistoryRevisionDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceMetadataDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.ScoreSheetDto;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.service.PieceHistoryService;
import ch.rafaelurben.sheetmusiclearner.backend.service.PieceService;
import ch.rafaelurben.sheetmusiclearner.backend.service.PieceTransferService;
import ch.rafaelurben.sheetmusiclearner.backend.service.UserService;
import jakarta.servlet.http.HttpServletResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequiredArgsConstructor
@Slf4j
public class PiecesController implements PiecesApi {

  private final PieceService pieceService;
  private final PieceHistoryService pieceHistoryService;
  private final PieceTransferService pieceTransferService;
  private final UserService userService;

  @Override
  public List<PieceMetadataDto> getPieces() {
    User user = userService.getCurrentUserEntity();
    return pieceService.getAllAccessiblePieces(user);
  }

  @Override
  public PieceDto createPiece(PieceCreateRequestDto pieceCreateRequestDto) {
    User user = userService.getCurrentUserEntity();
    return pieceService.createPiece(user, pieceCreateRequestDto);
  }

  @Override
  public PieceDto importPiece(MultipartFile file) {
    User user = userService.getCurrentUserEntity();
    return pieceTransferService.importPiece(user, file);
  }

  @Override
  public PieceDto getPiece(UUID id) {
    User user = userService.getCurrentUserEntity();
    return pieceService.getPieceById(user, id);
  }

  @Override
  public void deletePiece(UUID id) {
    User user = userService.getCurrentUserEntity();
    pieceService.deletePiece(user, id);
  }

  @Override
  public List<ScoreSheetDto> uploadScoreSheets(UUID id, List<MultipartFile> files) {
    User user = userService.getCurrentUserEntity();
    return pieceService.uploadScoreSheets(user, id, files);
  }

  @Override
  public Resource exportPiece(UUID id) {
    User user = userService.getCurrentUserEntity();
    PieceTransferService.PieceExportResult result = pieceTransferService.exportPiece(user, id);

    if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
      HttpServletResponse response = attrs.getResponse();
      if (response != null) {
        ContentDisposition disposition =
            ContentDisposition.attachment()
                .filename(result.filename(), StandardCharsets.UTF_8)
                .build();
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, disposition.toString());
        response.setContentType("application/zip");
      }
    }

    return new ByteArrayResource(result.content());
  }

  @Override
  public List<PieceHistoryRevisionDto> getPieceHistory(UUID id) {
    User user = userService.getCurrentUserEntity();
    return pieceHistoryService.getPieceHistoryById(user, id);
  }

  @Override
  public PieceDto previewPieceAtRevision(UUID id, Integer revisionId) {
    User user = userService.getCurrentUserEntity();
    return pieceHistoryService.previewPieceAtRevision(user, id, revisionId);
  }

  @Override
  public void revertPieceToRevision(UUID id, Integer revisionId) {
    User user = userService.getCurrentUserEntity();
    pieceHistoryService.restorePieceToRevision(user, id, revisionId);
  }
}
