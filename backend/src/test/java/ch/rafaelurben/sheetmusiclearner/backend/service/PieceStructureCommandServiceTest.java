/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static org.junit.jupiter.api.Assertions.*;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.*;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.InsufficientPermissionException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.NotImplementedException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralPieceNowAvailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PieceStructureUpdatedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PieceStructureCommandRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PieceStructureCommandType;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.repository.UserRepository;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.BaseSpringBootTest;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.TestUsers;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.ObjectMapper;

class PieceStructureCommandServiceTest extends BaseSpringBootTest {

  @Autowired private PieceService pieceService;
  @Autowired private PieceStructureCommandService commandService;
  @Autowired private UserRepository userRepository;
  @Autowired private ObjectMapper objectMapper;

  private User createUser(String label) {
    User user = TestUsers.createUser(UUID.randomUUID());
    user.setFirstName(label);
    user.setLastName(label);
    return userRepository.saveAndFlush(user);
  }

  private PieceDto createPiece(User owner) {
    TestUsers.setCurrentUser(owner);
    PieceCreateRequestDto req =
        new PieceCreateRequestDto()
            .title("Test Piece")
            .composer("Composer")
            .year("2026")
            .description("Desc")
            .difficulty("Medium")
            .bpmRange("100-140")
            .isPublic(false)
            .isDiscoverable(false);
    PieceDto dto = pieceService.createPiece(owner, req);
    getMessageAsserter()
        .assertSendToUser(
            owner.getId(),
            GeneralPieceNowAvailableEvent.class,
            event -> assertEquals(dto.getId(), event.piece().getId()));
    return dto;
  }

  private PieceStructureDto exec(
      User user,
      UUID pieceId,
      int expectedVersion,
      PieceStructureCommandType type,
      Object payload) {
    return commandService.applyCommand(
        user,
        pieceId,
        new PieceStructureCommandRequestDto(
            expectedVersion, type, objectMapper.valueToTree(payload)));
  }

  @Test
  void testUpsertSectionAutoSeedsDefaultsAndSupportsReorderAndRemove() {
    User owner = createUser("owner");
    PieceDto piece = createPiece(owner);

    PieceStructureDto v1 =
        exec(
            owner,
            piece.getId(),
            0,
            PieceStructureCommandType.UPSERT_SECTION,
            Map.of("name", "Line 1", "startBar", 1, "endBar", 4));
    assertEquals(1, v1.getVersion());
    assertEquals(4, v1.getTotalBars());
    assertEquals(1, v1.getMeterChanges().size());
    assertEquals(1, v1.getTempoEvents().size());
    assertEquals(1, v1.getSections().size());

    PieceStructureDto v2 =
        exec(
            owner,
            piece.getId(),
            1,
            PieceStructureCommandType.UPSERT_SECTION,
            Map.of("name", "Line 2", "startBar", 5, "endBar", 8));
    assertEquals(8, v2.getTotalBars());
    assertEquals(2, v2.getSections().size());

    UUID s1 = v2.getSections().get(0).getId();
    UUID s2 = v2.getSections().get(1).getId();

    PieceStructureDto v3 =
        exec(
            owner,
            piece.getId(),
            2,
            PieceStructureCommandType.REORDER_SECTIONS,
            Map.of("sectionIds", List.of(s2, s1)));
    assertEquals(s2, v3.getSections().get(0).getId());
    assertEquals(0, v3.getSections().get(0).getPosition());
    assertEquals(s1, v3.getSections().get(1).getId());
    assertEquals(1, v3.getSections().get(1).getPosition());

    PieceStructureDto v4 =
        exec(owner, piece.getId(), 3, PieceStructureCommandType.REMOVE_SECTION, Map.of("id", s2));
    assertEquals(1, v4.getSections().size());
    assertEquals(s1, v4.getSections().getFirst().getId());
    assertEquals(0, v4.getSections().getFirst().getPosition());

    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()), 4, PieceStructureUpdatedEvent.class, e -> {});
  }

  @Test
  void testTempoRampsWithNonLinearCurvesAndOverlapValidation() {
    User owner = createUser("owner");
    PieceDto piece = createPiece(owner);

    exec(
        owner, piece.getId(), 0, PieceStructureCommandType.SET_TOTAL_BARS, Map.of("totalBars", 16));

    // Sub-bar non-linear accelerando: bar 4 beat 2.5 -> bar 6 beat 3.0 (EASE_IN)
    PieceStructureDto v2 =
        exec(
            owner,
            piece.getId(),
            1,
            PieceStructureCommandType.UPSERT_TEMPO_EVENT,
            Map.of(
                "type",
                "RAMP",
                "startBar",
                4,
                "startBeat",
                2.5,
                "endBar",
                6,
                "endBeat",
                3.0,
                "targetBpm",
                150.0,
                "curve",
                "EASE_IN",
                "label",
                "accel."));
    assertEquals(2, v2.getTempoEvents().size());
    assertEquals(TempoCurve.EASE_IN, v2.getTempoEvents().get(1).getCurve());

    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()), 2, PieceStructureUpdatedEvent.class, e -> {});

    // Overlapping ramp should be rejected
    assertThrows(
        BadRequestException.class,
        () ->
            commandService.applyCommand(
                owner,
                piece.getId(),
                new PieceStructureCommandRequestDto(
                    2,
                    PieceStructureCommandType.UPSERT_TEMPO_EVENT,
                    objectMapper.valueToTree(
                        Map.of(
                            "type",
                            "RAMP",
                            "startBar",
                            5,
                            "startBeat",
                            1.0,
                            "endBar",
                            8,
                            "endBeat",
                            1.0,
                            "targetBpm",
                            90.0,
                            "curve",
                            "EXPONENTIAL")))));
  }

  @Test
  void testRepeatRulesNestingAndVoltaNotImplemented() {
    User owner = createUser("owner");
    PieceDto piece = createPiece(owner);

    exec(
        owner, piece.getId(), 0, PieceStructureCommandType.SET_TOTAL_BARS, Map.of("totalBars", 16));

    // Outer repeat [1..12]
    exec(
        owner,
        piece.getId(),
        1,
        PieceStructureCommandType.UPSERT_REPEAT_RULE,
        Map.of("startBar", 1, "endBar", 12, "repeatCount", 2));

    // Strictly nested repeat [5..8] is allowed
    PieceStructureDto v3 =
        exec(
            owner,
            piece.getId(),
            2,
            PieceStructureCommandType.UPSERT_REPEAT_RULE,
            Map.of("startBar", 5, "endBar", 8, "repeatCount", 3));
    assertEquals(2, v3.getRepeatRules().size());

    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()), 3, PieceStructureUpdatedEvent.class, e -> {});

    // Crossing repeat [7..14] is rejected
    assertThrows(
        BadRequestException.class,
        () ->
            commandService.applyCommand(
                owner,
                piece.getId(),
                new PieceStructureCommandRequestDto(
                    3,
                    PieceStructureCommandType.UPSERT_REPEAT_RULE,
                    objectMapper.valueToTree(
                        Map.of("startBar", 7, "endBar", 14, "repeatCount", 2)))));

    // Non-empty voltas throws NotImplementedException
    assertThrows(
        NotImplementedException.class,
        () ->
            commandService.applyCommand(
                owner,
                piece.getId(),
                new PieceStructureCommandRequestDto(
                    3,
                    PieceStructureCommandType.UPSERT_REPEAT_RULE,
                    objectMapper.valueToTree(
                        Map.of(
                            "startBar",
                            13,
                            "endBar",
                            16,
                            "repeatCount",
                            2,
                            "voltas",
                            List.of(
                                Map.of(
                                    "id",
                                    UUID.randomUUID(),
                                    "passes",
                                    List.of(1),
                                    "startBar",
                                    15,
                                    "endBar",
                                    15)))))));
  }

  @Test
  void testInsertAndDeleteBarsShiftAllTracks() {
    User owner = createUser("owner");
    PieceDto piece = createPiece(owner);

    exec(
        owner,
        piece.getId(),
        0,
        PieceStructureCommandType.UPSERT_SECTION,
        Map.of("name", "Part A", "startBar", 1, "endBar", 4));
    exec(
        owner,
        piece.getId(),
        1,
        PieceStructureCommandType.UPSERT_SECTION,
        Map.of("name", "Part B", "startBar", 5, "endBar", 8));
    exec(
        owner,
        piece.getId(),
        2,
        PieceStructureCommandType.UPSERT_REPEAT_RULE,
        Map.of("startBar", 5, "endBar", 8, "repeatCount", 2));
    exec(
        owner,
        piece.getId(),
        3,
        PieceStructureCommandType.UPSERT_PAUSE_RULE,
        Map.of("afterBar", 8, "onPass", 2));

    // Insert 2 bars at bar 5 -> Part B, repeat, and pause shift +2
    PieceStructureDto afterInsert =
        exec(
            owner,
            piece.getId(),
            4,
            PieceStructureCommandType.INSERT_BARS,
            Map.of("atBar", 5, "count", 2));
    assertEquals(10, afterInsert.getTotalBars());
    assertEquals(7, afterInsert.getSections().get(1).getStartBar());
    assertEquals(10, afterInsert.getSections().get(1).getEndBar());
    assertEquals(7, afterInsert.getRepeatRules().getFirst().getStartBar());
    assertEquals(10, afterInsert.getRepeatRules().getFirst().getEndBar());
    assertEquals(10, afterInsert.getPauseRules().getFirst().getAfterBar());

    // Delete those 2 bars -> everything shifts back
    PieceStructureDto afterDelete =
        exec(
            owner,
            piece.getId(),
            5,
            PieceStructureCommandType.DELETE_BARS,
            Map.of("atBar", 5, "count", 2));
    assertEquals(8, afterDelete.getTotalBars());
    assertEquals(5, afterDelete.getSections().get(1).getStartBar());
    assertEquals(8, afterDelete.getSections().get(1).getEndBar());
    assertEquals(8, afterDelete.getPauseRules().getFirst().getAfterBar());

    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()), 6, PieceStructureUpdatedEvent.class, e -> {});
  }

  @Test
  void testOptimisticLockConflictAndPermissions() {
    User owner = createUser("owner");
    User outsider = createUser("outsider");
    PieceDto piece = createPiece(owner);

    exec(owner, piece.getId(), 0, PieceStructureCommandType.SET_TOTAL_BARS, Map.of("totalBars", 4));
    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()), 1, PieceStructureUpdatedEvent.class, e -> {});

    // Stale expectedVersion 0 fails
    assertThrows(
        BadRequestException.class,
        () ->
            commandService.applyCommand(
                owner,
                piece.getId(),
                new PieceStructureCommandRequestDto(
                    0,
                    PieceStructureCommandType.SET_TOTAL_BARS,
                    objectMapper.valueToTree(Map.of("totalBars", 8)))));

    // Unauthorized user fails
    assertThrows(
        InsufficientPermissionException.class,
        () ->
            commandService.applyCommand(
                outsider,
                piece.getId(),
                new PieceStructureCommandRequestDto(
                    1,
                    PieceStructureCommandType.SET_TOTAL_BARS,
                    objectMapper.valueToTree(Map.of("totalBars", 8)))));
  }
}
