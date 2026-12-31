/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.*;
import ch.rafaelurben.sheetmusiclearner.backend.config.auditing.AuditRevisionListener;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ErrorCode;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PieceHistoryRevertedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.PieceMapper;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.ScoreSheetMapper;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.UserMapper;
import ch.rafaelurben.sheetmusiclearner.backend.model.Piece;
import ch.rafaelurben.sheetmusiclearner.backend.model.PieceStructure;
import ch.rafaelurben.sheetmusiclearner.backend.model.ScoreSheet;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.model.auditing.AuditRevisionEntry;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.PieceStructureDocument;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PieceRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.UserRepository;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.hibernate.envers.AuditReader;
import org.hibernate.envers.AuditReaderFactory;
import org.hibernate.envers.exception.RevisionDoesNotExistException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@RequiredArgsConstructor
@Slf4j
public class PieceHistoryServiceImpl implements PieceHistoryService {

  private final PieceRepository pieceRepository;
  private final UserRepository userRepository;
  private final EntityManager entityManager;
  private final UserMapper userMapper;
  private final PieceMapper pieceMapper;
  private final MessagingService messagingService;
  private final PieceService pieceService;
  private final ScoreSheetMapper scoreSheetMapper;

  private List<PieceHistoryRevisionDto> loadHistoryRevisions(final UUID pieceId) {
    AuditReader auditReader = AuditReaderFactory.get(entityManager);
    Set<Number> combinedRevisions = new TreeSet<>(Comparator.comparingLong(Number::longValue));
    combinedRevisions.addAll(auditReader.getRevisions(Piece.class, pieceId));
    combinedRevisions.addAll(auditReader.getRevisions(PieceStructure.class, pieceId));
    List<Number> revisionNumbers = new ArrayList<>(combinedRevisions); // ascending (oldest first)
    Map<Number, AuditRevisionEntry> revisionMap =
        auditReader.findRevisions(AuditRevisionEntry.class, combinedRevisions);

    Map<UUID, UserDto> userCache = new HashMap<>();

    List<PieceHistoryRevisionDto> history = new ArrayList<>();
    for (Number revisionNumber : revisionNumbers) {
      AuditRevisionEntry auditRevisionEntry = revisionMap.get(revisionNumber);
      UUID userId = auditRevisionEntry.getUserId();

      UserDto userDto =
          userCache.computeIfAbsent(
              userId, id -> userRepository.findById(id).map(userMapper::toDto).orElse(null));

      PieceHistoryRevisionDto dto = new PieceHistoryRevisionDto();
      dto.setRevisionId(revisionNumber.intValue());
      dto.setUser(userDto);
      dto.setTimestamp(Instant.ofEpochMilli(auditRevisionEntry.getTimestamp()).toString());
      dto.setRevisionKind(auditRevisionEntry.getRevisionKind());
      history.add(dto);
    }

    // Sort by revision ID in descending order (most recent first)
    return history.reversed();
  }

  @Override
  @Transactional(readOnly = true)
  public List<PieceHistoryRevisionDto> getPieceHistoryById(User user, UUID pieceId) {
    pieceService.ensureUserPermission(
        user, pieceId, Set.of(PermissionType.EDITOR, PermissionType.OWNER));
    return loadHistoryRevisions(pieceId);
  }

  private Piece getHistoricalPiece(
      final AuditReader auditReader, final UUID pieceId, final Number revisionId) {
    AuditRevisionEntry revisionEntry;
    try {
      revisionEntry = auditReader.findRevision(AuditRevisionEntry.class, revisionId);
    } catch (RevisionDoesNotExistException e) {
      throw new ObjectNotFoundException(
          "Revision not found: " + revisionId + " for piece: " + pieceId);
    }

    if (revisionEntry.getRevisionKind() == RevisionKind.DELETE) {
      throw new BadRequestException(
          ErrorCode.PIECE_DELETE_REVISION_UNAVAILABLE,
          "Cannot preview or revert to a delete revision: " + revisionId);
    }

    Piece historicalPiece = auditReader.find(Piece.class, pieceId, revisionId);
    if (historicalPiece == null) {
      Set<Number> pieceRevisions = new HashSet<>(auditReader.getRevisions(Piece.class, pieceId));
      if (pieceRevisions.contains(revisionId)) {
        throw new BadRequestException(
            ErrorCode.PIECE_DELETE_REVISION_UNAVAILABLE,
            "Cannot preview or revert to a delete revision: " + revisionId);
      }
      throw new ObjectNotFoundException(
          "Revision not found: " + revisionId + " for piece: " + pieceId);
    }
    return historicalPiece;
  }

  @Override
  @Transactional(readOnly = true)
  public PieceDto previewPieceAtRevision(User user, UUID pieceId, Integer revisionId) {
    pieceService.ensureUserPermission(
        user, pieceId, Set.of(PermissionType.EDITOR, PermissionType.OWNER));

    AuditReader auditReader = AuditReaderFactory.get(entityManager);

    Piece historicalPiece = getHistoricalPiece(auditReader, pieceId, revisionId);
    return pieceMapper.toDto(historicalPiece);
  }

  @Override
  @Transactional
  public void restorePieceToRevision(User user, UUID pieceId, Integer revisionId) {
    pieceService.ensureUserPermission(user, pieceId, Set.of(PermissionType.OWNER));

    AuditReader auditReader = AuditReaderFactory.get(entityManager);

    Piece historicalPiece = getHistoricalPiece(auditReader, pieceId, revisionId);
    Piece currentPiece = pieceRepository.getReferenceById(pieceId);

    AuditRevisionListener.setRevisionKind(RevisionKind.REVERT);
    if (TransactionSynchronizationManager.isSynchronizationActive()) {
      TransactionSynchronizationManager.registerSynchronization(
          new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
              AuditRevisionListener.clearRevisionKind();
            }
          });
    }

    try {
      // Clear scoresheets
      currentPiece.getScoreSheets().clear();

      // Restore scoresheets
      Map<UUID, ScoreSheet> restoredScoreSheetByHistoricalId = new HashMap<>();
      for (ScoreSheet historicalScoreSheet : historicalPiece.getScoreSheets()) {
        ScoreSheet newScoreSheet = new ScoreSheet();
        scoreSheetMapper.updateFromHistoricalVersion(newScoreSheet, historicalScoreSheet);
        newScoreSheet.setPiece(currentPiece);
        currentPiece.getScoreSheets().add(newScoreSheet);
        restoredScoreSheetByHistoricalId.put(historicalScoreSheet.getId(), newScoreSheet);
      }

      // Finish metadata update and flush so restored score sheets receive generated IDs
      pieceMapper.updateFromHistoricalVersion(currentPiece, historicalPiece);
      entityManager.flush();

      // Restore PieceStructure JSONB snapshot with remapped score sheet IDs
      Map<UUID, UUID> scoreSheetIdMap = new HashMap<>();
      for (Map.Entry<UUID, ScoreSheet> entry : restoredScoreSheetByHistoricalId.entrySet()) {
        scoreSheetIdMap.put(entry.getKey(), entry.getValue().getId());
      }
      PieceStructureDocument restoredDoc =
          historicalPiece.getStructure() != null
                  && historicalPiece.getStructure().getStructure() != null
              ? historicalPiece.getStructure().getStructure().copy()
              : PieceStructureDocument.empty();
      restoredDoc.remapScoreSheetIds(scoreSheetIdMap);

      PieceStructure currentStructure = currentPiece.getStructure();
      if (currentStructure == null) {
        currentStructure = PieceStructure.emptyFor(currentPiece);
        currentPiece.setStructure(currentStructure);
      }
      currentStructure.setStructure(restoredDoc);

      entityManager.flush();
    } finally {
      if (!TransactionSynchronizationManager.isSynchronizationActive()) {
        AuditRevisionListener.clearRevisionKind();
      }
    }
    log.info("Piece {} reverted to revision {}", pieceId, revisionId);

    messagingService.send(
        Destinations.topicPiece(pieceId),
        new PieceHistoryRevertedEvent(pieceMapper.toDto(currentPiece)).asDto());
  }
}
