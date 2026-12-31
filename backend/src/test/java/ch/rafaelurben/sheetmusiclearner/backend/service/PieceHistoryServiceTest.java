/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static org.hibernate.Hibernate.initialize;
import static org.junit.jupiter.api.Assertions.*;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.*;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ErrorCode;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralPieceNowAvailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralPieceNowUnavailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PieceDeletedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PieceHistoryRevertedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.model.*;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.*;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PermissionRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PieceRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.UserRepository;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.BaseSpringBootTest;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.TestUsers;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import jakarta.persistence.EntityManager;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.hibernate.envers.AuditReaderFactory;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

class PieceHistoryServiceTest extends BaseSpringBootTest {

  @Autowired private PieceHistoryServiceImpl pieceHistoryService;
  @Autowired private PieceService pieceService;
  @Autowired private AdminService adminService;
  @Autowired private PieceRepository pieceRepository;
  @Autowired private PermissionRepository permissionRepository;
  @Autowired private UserRepository userRepository;
  @Autowired private EntityManager entityManager;
  @Autowired private PlatformTransactionManager transactionManager;

  @Test
  void restorePieceToRevisionRestoresPieceSectionsAndScoreSheetsButKeepsPermissions() {
    User owner = persistUser("owner");
    User editor = persistUser("editor");
    Piece originalPiece = persistOriginalPieceGraph();
    persistPermission(originalPiece, owner, PermissionType.OWNER);
    persistPermission(originalPiece, editor, PermissionType.EDITOR);

    UUID pieceId = originalPiece.getId();
    Integer originalRevision =
        new TransactionTemplate(transactionManager)
            .execute(
                ignored ->
                    AuditReaderFactory.get(entityManager)
                        .getRevisions(Piece.class, pieceId)
                        .stream()
                        .findFirst()
                        .orElseThrow()
                        .intValue());

    entityManager.clear();

    new TransactionTemplate(transactionManager)
        .executeWithoutResult(
            ignored -> {
              Piece mutatedPiece = pieceRepository.findById(pieceId).orElseThrow();
              ScoreSheet mutatedScoreSheet = mutatedPiece.getScoreSheets().getFirst();
              PieceStructureDocument mutatedDoc = mutatedPiece.getStructure().getStructure().copy();

              mutatedPiece.setTitle("Changed title");
              mutatedPiece.setComposer("Changed composer");
              mutatedPiece.setYear("2025");
              mutatedPiece.setDescription("Changed description");
              mutatedPiece.setDifficulty("Hard");
              mutatedPiece.setBpmRange("90-110");
              mutatedPiece.setIsPublic(true);
              mutatedPiece.setIsDiscoverable(true);

              mutatedScoreSheet.setTitle("Changed sheet title");
              mutatedScoreSheet.setPosition(7);
              mutatedScoreSheet.setS3Key("changed-s3-key");
              mutatedScoreSheet.setImageUrl("https://example.test/changed-sheet.png");

              mutatedDoc.setTotalBars(16);
              mutatedDoc.getTempoEvents().getFirst().setTargetBpm(96.0);
              mutatedDoc.getSections().getFirst().setName("Changed section name");
              mutatedDoc.getSections().getFirst().setEndBar(16);
              mutatedPiece.getStructure().setStructure(mutatedDoc);

              entityManager.flush();
            });

    entityManager.clear();

    PieceDto preRestorePreview =
        pieceHistoryService.previewPieceAtRevision(owner, pieceId, originalRevision);

    assertDoesNotThrow(
        () -> pieceHistoryService.restorePieceToRevision(owner, pieceId, originalRevision));

    entityManager.clear();

    PieceDto postRestorePreview =
        pieceHistoryService.previewPieceAtRevision(owner, pieceId, originalRevision);

    Piece restoredPiece =
        new TransactionTemplate(transactionManager)
            .execute(
                ignored -> {
                  Piece piece = pieceRepository.findById(pieceId).orElseThrow();
                  initialize(piece.getStructure());
                  initialize(piece.getScoreSheets());
                  return piece;
                });
    List<ScoreSheet> restoredScoreSheets = restoredPiece.getScoreSheets();
    PieceStructureDocument restoredStructure = restoredPiece.getStructure().getStructure();

    try {
      assertPreviewPieceContent(preRestorePreview, pieceId);
      assertEquals(preRestorePreview, postRestorePreview);
      assertRestoredPiece(restoredPiece);
      assertRestoredChildren(restoredScoreSheets, restoredStructure);
      assertPermissionsPreserved(pieceId, owner.getId(), editor.getId());
      assertRevertEvent(pieceId);
      assertHistoryRevisionKinds(pieceId, owner);
    } finally {
      entityManager.clear();
      new TransactionTemplate(transactionManager)
          .executeWithoutResult(
              ignored -> {
                Piece pieceToDelete = pieceRepository.findById(pieceId).orElseThrow();
                pieceRepository.delete(pieceToDelete);
                pieceRepository.flush();
              });
    }
  }

  @Test
  void deleteAndRestoreCreatesDeleteRevisionThatCannotBePreviewedOrReverted() {
    User owner = persistUser("owner");
    User admin = persistUser("admin");
    Piece originalPiece = persistOriginalPieceGraph();
    persistPermission(originalPiece, owner, PermissionType.OWNER);

    UUID pieceId = originalPiece.getId();

    try {
      TestUsers.setCurrentUser(owner);
      pieceService.deletePiece(owner, pieceId);
      getMessageAsserter()
          .assertSendToUsers(
              Set.of(owner.getId()),
              GeneralPieceNowUnavailableEvent.class,
              payload -> assertEquals(pieceId, payload.pieceId()));
      getMessageAsserter()
          .assertSend(Destinations.topicPiece(pieceId), PieceDeletedEvent.class, null);

      TestUsers.setCurrentUser(admin, List.of("ADMIN"));
      adminService.restorePiece(admin, pieceId);
      getMessageAsserter()
          .assertSendToUser(
              admin.getId(),
              GeneralPieceNowAvailableEvent.class,
              payload -> assertEquals(pieceId, payload.piece().getId()));

      List<PieceHistoryRevisionDto> history =
          pieceHistoryService.getPieceHistoryById(admin, pieceId);

      assertEquals(3, history.size());
      assertEquals(RevisionKind.RESTORE, history.get(0).getRevisionKind());
      assertEquals(RevisionKind.DELETE, history.get(1).getRevisionKind());
      assertEquals(RevisionKind.DEFAULT, history.get(2).getRevisionKind());

      Integer deleteRevisionId = history.get(1).getRevisionId();

      BadRequestException previewEx =
          assertThrows(
              BadRequestException.class,
              () -> pieceHistoryService.previewPieceAtRevision(admin, pieceId, deleteRevisionId));
      assertEquals(ErrorCode.PIECE_DELETE_REVISION_UNAVAILABLE, previewEx.getErrorCode());

      BadRequestException revertEx =
          assertThrows(
              BadRequestException.class,
              () -> pieceHistoryService.restorePieceToRevision(admin, pieceId, deleteRevisionId));
      assertEquals(ErrorCode.PIECE_DELETE_REVISION_UNAVAILABLE, revertEx.getErrorCode());
    } finally {
      entityManager.clear();
      new TransactionTemplate(transactionManager)
          .executeWithoutResult(
              ignored ->
                  pieceRepository
                      .findById(pieceId)
                      .ifPresent(
                          piece -> {
                            pieceRepository.delete(piece);
                            pieceRepository.flush();
                          }));
    }
  }

  private void assertRestoredPiece(Piece restoredPiece) {
    assertAll(
        () -> assertEquals("Original title", restoredPiece.getTitle()),
        () -> assertEquals("Original composer", restoredPiece.getComposer()),
        () -> assertEquals("2026", restoredPiece.getYear()),
        () -> assertEquals("Original description", restoredPiece.getDescription()),
        () -> assertEquals("Easy", restoredPiece.getDifficulty()),
        () -> assertEquals("60-80", restoredPiece.getBpmRange()),
        () -> assertTrue(restoredPiece.isPublic()),
        () -> assertTrue(restoredPiece.isDiscoverable()));
  }

  private void assertRestoredChildren(
      List<ScoreSheet> restoredScoreSheets, PieceStructureDocument restoredStructure) {
    assertAll(
        () -> assertEquals(1, restoredScoreSheets.size()),
        () -> assertEquals(8, restoredStructure.getTotalBars()),
        () -> assertEquals(1, restoredStructure.getSections().size()));

    ScoreSheet restoredScoreSheet = restoredScoreSheets.getFirst();
    VisualSection restoredSection = restoredStructure.getSections().getFirst();

    assertAll(
        () -> assertEquals("Original sheet title", restoredScoreSheet.getTitle()),
        () -> assertEquals(0, restoredScoreSheet.getPosition()),
        () -> assertEquals("original-s3-key", restoredScoreSheet.getS3Key()),
        () ->
            assertEquals(
                "https://example.test/original-sheet.png", restoredScoreSheet.getImageUrl()),
        () -> assertEquals("Original section", restoredSection.getName()),
        () -> assertEquals(0, restoredSection.getPosition()),
        () -> assertEquals(1, restoredSection.getStartBar()),
        () -> assertEquals(8, restoredSection.getEndBar()),
        () -> assertEquals(4, restoredStructure.getMeterChanges().getFirst().getNumerator()),
        () -> assertEquals(4, restoredStructure.getMeterChanges().getFirst().getDenominator()),
        () -> assertEquals(120.0, restoredStructure.getTempoEvents().getFirst().getTargetBpm()),
        () -> assertEquals(restoredScoreSheet.getId(), restoredSection.getScoreSheetId()));
  }

  private void assertPermissionsPreserved(UUID pieceId, UUID ownerId, UUID editorId) {
    assertAll(
        () -> assertEquals(PermissionType.OWNER, getPermission(pieceId, ownerId)),
        () -> assertEquals(PermissionType.EDITOR, getPermission(pieceId, editorId)));
  }

  private void assertRevertEvent(UUID pieceId) {
    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(pieceId),
            PieceHistoryRevertedEvent.class,
            payload -> assertEquals(pieceId, payload.piece().getId()));
  }

  private void assertHistoryRevisionKinds(UUID pieceId, User owner) {
    List<PieceHistoryRevisionDto> history = pieceHistoryService.getPieceHistoryById(owner, pieceId);

    assertAll(
        () -> assertEquals(3, history.size()),
        () -> assertEquals(RevisionKind.REVERT, history.getFirst().getRevisionKind()),
        () -> assertEquals(RevisionKind.DEFAULT, history.get(1).getRevisionKind()),
        () -> assertEquals(RevisionKind.DEFAULT, history.getLast().getRevisionKind()));
  }

  private void assertPreviewPieceContent(PieceDto preview, UUID pieceId) {
    assertAll(
        () -> assertEquals(pieceId, preview.getId()),
        () -> assertEquals("Original title", preview.getTitle()),
        () -> assertEquals("Original composer", preview.getComposer()),
        () -> assertEquals("2026", preview.getYear()),
        () -> assertEquals("Original description", preview.getDescription()),
        () -> assertEquals("Easy", preview.getDifficulty()),
        () -> assertEquals("60-80", preview.getBpmRange()),
        () -> assertFalse(preview.getIsPublic()),
        () -> assertFalse(preview.getIsDiscoverable()),
        () -> assertEquals(1, preview.getScoreSheets().size()),
        () -> assertEquals(8, preview.getStructure().getTotalBars()),
        () -> assertEquals(1, preview.getStructure().getSections().size()));

    assertPreviewScoreSheet(preview);
    assertPreviewSection(preview);
  }

  private void assertPreviewScoreSheet(PieceDto preview) {
    ScoreSheetDto previewScoreSheet = preview.getScoreSheets().getFirst();

    assertAll(
        () -> assertEquals(0, previewScoreSheet.getPosition()),
        () -> assertEquals("Original sheet title", previewScoreSheet.getTitle()),
        () ->
            assertEquals(
                URI.create("https://example.test/original-sheet.png"),
                previewScoreSheet.getImageUrl()));
  }

  private void assertPreviewSection(PieceDto preview) {
    PieceStructureDto structure = preview.getStructure();
    SectionDto previewSection = structure.getSections().getFirst();

    assertAll(
        () -> assertEquals(0, previewSection.getPosition()),
        () -> assertEquals("Original section", previewSection.getName()),
        () -> assertEquals(1, previewSection.getStartBar()),
        () -> assertEquals(8, previewSection.getEndBar()),
        () -> assertEquals(4, structure.getMeterChanges().getFirst().getNumerator()),
        () -> assertEquals(4, structure.getMeterChanges().getFirst().getDenominator()),
        () -> assertEquals(120.0, structure.getTempoEvents().getFirst().getTargetBpm()),
        () -> assertEquals(0.1f, previewSection.getPosX1(), 0.0001f),
        () -> assertEquals(0.2f, previewSection.getPosY1(), 0.0001f),
        () -> assertEquals(0.3f, previewSection.getPosX2(), 0.0001f),
        () -> assertEquals(0.4f, previewSection.getPosY2(), 0.0001f));
  }

  private User persistUser(String label) {
    User user = TestUsers.createUser(UUID.randomUUID());
    user.setFirstName(label);
    user.setLastName(label);
    return userRepository.saveAndFlush(user);
  }

  private Piece persistOriginalPieceGraph() {
    return new TransactionTemplate(transactionManager)
        .execute(
            ignored -> {
              Piece piece =
                  Piece.builder()
                      .title("Original title")
                      .composer("Original composer")
                      .year("2026")
                      .description("Original description")
                      .difficulty("Easy")
                      .bpmRange("60-80")
                      .isPublic(false)
                      .isDiscoverable(false)
                      .build();

              ScoreSheet scoreSheet =
                  ScoreSheet.builder()
                      .title("Original sheet title")
                      .position(0)
                      .s3Key("original-s3-key")
                      .imageUrl("https://example.test/original-sheet.png")
                      .build();

              piece.setScoreSheets(new ArrayList<>(List.of(scoreSheet)));
              scoreSheet.setPiece(piece);

              Piece saved = pieceRepository.saveAndFlush(piece);

              PieceStructureDocument doc =
                  PieceStructureDocument.builder()
                      .totalBars(8)
                      .meterChanges(
                          new ArrayList<>(
                              List.of(
                                  MeterChange.builder()
                                      .id(UUID.randomUUID())
                                      .startBar(1)
                                      .numerator(4)
                                      .denominator(4)
                                      .build())))
                      .tempoEvents(
                          new ArrayList<>(
                              List.of(
                                  TempoEvent.builder()
                                      .id(UUID.randomUUID())
                                      .type(TempoEventType.SET)
                                      .startBar(1)
                                      .startBeat(1.0)
                                      .targetBpm(120.0)
                                      .build())))
                      .sections(
                          new ArrayList<>(
                              List.of(
                                  VisualSection.builder()
                                      .id(UUID.randomUUID())
                                      .position(0)
                                      .name("Original section")
                                      .startBar(1)
                                      .endBar(8)
                                      .scoreSheetId(saved.getScoreSheets().getFirst().getId())
                                      .posX1(0.1f)
                                      .posY1(0.2f)
                                      .posX2(0.3f)
                                      .posY2(0.4f)
                                      .build())))
                      .build();
              PieceStructure structure = PieceStructure.emptyFor(saved);
              structure.setStructure(doc);
              saved.setStructure(structure);

              return pieceRepository.saveAndFlush(saved);
            });
  }

  private void persistPermission(Piece piece, User user, PermissionType permissionType) {
    permissionRepository.saveAndFlush(
        PiecePermission.builder().piece(piece).user(user).permissionType(permissionType).build());
  }

  private PermissionType getPermission(UUID pieceId, UUID userId) {
    return permissionRepository
        .findByPieceIdAndUserId(pieceId, userId)
        .orElseThrow()
        .getPermissionType();
  }
}
