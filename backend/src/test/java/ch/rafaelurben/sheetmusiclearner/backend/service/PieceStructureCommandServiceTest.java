/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static org.junit.jupiter.api.Assertions.*;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.*;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.InsufficientPermissionException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralPieceNowAvailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PieceStructureUpdatedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PieceStructureCommandRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PieceStructureCommandRequestDto.*;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.Volta;
import ch.rafaelurben.sheetmusiclearner.backend.repository.UserRepository;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.BaseSpringBootTest;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.TestUsers;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import java.util.List;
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

  @Test
  void testDiscriminatedJsonDeserialization() {
    String json =
        """
        {
          "commandType": "UPSERT_TEMPO_EVENT",
          "expectedVersion": 2,
          "type": "RAMP",
          "startBar": 4,
          "startBeat": 2.5,
          "endBar": 6,
          "endBeat": 1.0,
          "targetBpm": 145.0,
          "curve": "EASE_IN",
          "label": "accel."
        }
        """;

    PieceStructureCommandRequestDto parsed =
        objectMapper.readValue(json, PieceStructureCommandRequestDto.class);
    UpsertTempoEvent cmd = assertInstanceOf(UpsertTempoEvent.class, parsed);
    assertEquals(2, cmd.expectedVersion());
    assertEquals(TempoEventType.RAMP, cmd.type());
    assertEquals(TempoCurve.EASE_IN, cmd.curve());
    assertEquals(145.0, cmd.targetBpm());
  }

  @Test
  void testUpsertSectionAutoSeedsDefaultsAndSupportsReorderAndRemove() {
    User owner = createUser("owner");
    PieceDto piece = createPiece(owner);

    PieceStructureDto v1 =
        commandService.applyCommand(
            owner,
            piece.getId(),
            new UpsertSection(0, null, null, "Line 1", 1, 4, null, null, null, null, null));
    assertEquals(1, v1.getVersion());
    assertEquals(4, v1.getTotalBars());
    assertEquals(1, v1.getMeterChanges().size());
    assertEquals(1, v1.getTempoEvents().size());
    assertEquals(1, v1.getSections().size());

    PieceStructureDto v2 =
        commandService.applyCommand(
            owner,
            piece.getId(),
            new UpsertSection(1, null, null, "Line 2", 5, 8, null, null, null, null, null));
    assertEquals(2, v2.getVersion());
    assertEquals(8, v2.getTotalBars());
    assertEquals(2, v2.getSections().size());

    UUID s1 = v2.getSections().get(0).getId();
    UUID s2 = v2.getSections().get(1).getId();

    PieceStructureDto v3 =
        commandService.applyCommand(owner, piece.getId(), new ReorderSections(2, List.of(s2, s1)));
    assertEquals(3, v3.getVersion());
    assertEquals(s2, v3.getSections().get(0).getId());
    assertEquals(0, v3.getSections().get(0).getPosition());
    assertEquals(s1, v3.getSections().get(1).getId());
    assertEquals(1, v3.getSections().get(1).getPosition());

    PieceStructureDto v4 =
        commandService.applyCommand(owner, piece.getId(), new RemoveSection(3, s2));
    assertEquals(4, v4.getVersion());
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

    commandService.applyCommand(owner, piece.getId(), new SetTotalBars(0, 16));

    PieceStructureDto v2 =
        commandService.applyCommand(
            owner,
            piece.getId(),
            new UpsertTempoEvent(
                1,
                null,
                TempoEventType.RAMP,
                4,
                2.5,
                6,
                3.0,
                null,
                150.0,
                TempoCurve.EASE_IN,
                "accel."));
    assertEquals(2, v2.getTempoEvents().size());
    assertEquals(TempoCurve.EASE_IN, v2.getTempoEvents().get(1).getCurve());

    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()), 2, PieceStructureUpdatedEvent.class, e -> {});

    assertThrows(
        BadRequestException.class,
        () ->
            commandService.applyCommand(
                owner,
                piece.getId(),
                new UpsertTempoEvent(
                    2,
                    null,
                    TempoEventType.RAMP,
                    5,
                    1.0,
                    8,
                    1.0,
                    null,
                    90.0,
                    TempoCurve.EXPONENTIAL,
                    null)));
  }

  @Test
  void testRepeatRulesNestingAndVoltaNotImplemented() {
    User owner = createUser("owner");
    PieceDto piece = createPiece(owner);

    commandService.applyCommand(owner, piece.getId(), new SetTotalBars(0, 16));
    commandService.applyCommand(
        owner, piece.getId(), new UpsertRepeatRule(1, null, 1, 12, 2, List.of()));

    PieceStructureDto v3 =
        commandService.applyCommand(
            owner, piece.getId(), new UpsertRepeatRule(2, null, 5, 8, 3, List.of()));
    assertEquals(2, v3.getRepeatRules().size());

    // Valid 1st / 2nd ending voltas on bars [13..16]
    PieceStructureDto v4 =
        commandService.applyCommand(
            owner,
            piece.getId(),
            new UpsertRepeatRule(
                3,
                null,
                13,
                16,
                2,
                List.of(
                    Volta.builder().passes(List.of(1)).startBar(15).endBar(15).build(),
                    Volta.builder().passes(List.of(2)).startBar(16).endBar(16).build())));
    assertEquals(3, v4.getRepeatRules().size());
    RepeatRuleDto voltaRepeat = v4.getRepeatRules().getLast();
    assertEquals(2, voltaRepeat.getVoltas().size());
    assertNotNull(voltaRepeat.getVoltas().get(0).getId());
    assertEquals(List.of(1), voltaRepeat.getVoltas().get(0).getPasses());
    assertEquals(List.of(2), voltaRepeat.getVoltas().get(1).getPasses());

    // Overlapping voltas rejected
    assertThrows(
        BadRequestException.class,
        () ->
            commandService.applyCommand(
                owner,
                piece.getId(),
                new UpsertRepeatRule(
                    4,
                    voltaRepeat.getId(),
                    13,
                    16,
                    2,
                    List.of(
                        Volta.builder().passes(List.of(1)).startBar(14).endBar(15).build(),
                        Volta.builder().passes(List.of(2)).startBar(15).endBar(16).build()))));

    // Duplicate pass across voltas rejected
    assertThrows(
        BadRequestException.class,
        () ->
            commandService.applyCommand(
                owner,
                piece.getId(),
                new UpsertRepeatRule(
                    4,
                    voltaRepeat.getId(),
                    13,
                    16,
                    2,
                    List.of(
                        Volta.builder().passes(List.of(1)).startBar(14).endBar(14).build(),
                        Volta.builder().passes(List.of(1)).startBar(16).endBar(16).build()))));

    // Inserting 2 bars at bar 14 shifts voltas +2
    PieceStructureDto v5 =
        commandService.applyCommand(owner, piece.getId(), new InsertBars(4, 14, 2));
    RepeatRuleDto shiftedRepeat = v5.getRepeatRules().getLast();
    assertEquals(17, shiftedRepeat.getVoltas().get(0).getStartBar());
    assertEquals(18, shiftedRepeat.getVoltas().get(1).getStartBar());

    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()), 5, PieceStructureUpdatedEvent.class, e -> {});
  }

  @Test
  void testInsertAndDeleteBarsShiftAllTracks() {
    User owner = createUser("owner");
    PieceDto piece = createPiece(owner);

    commandService.applyCommand(
        owner,
        piece.getId(),
        new UpsertSection(0, null, null, "Part A", 1, 4, null, null, null, null, null));
    commandService.applyCommand(
        owner,
        piece.getId(),
        new UpsertSection(1, null, null, "Part B", 5, 8, null, null, null, null, null));
    commandService.applyCommand(
        owner, piece.getId(), new UpsertRepeatRule(2, null, 5, 8, 2, List.of()));
    commandService.applyCommand(owner, piece.getId(), new UpsertPauseRule(3, null, 8, 2));

    PieceStructureDto afterInsert =
        commandService.applyCommand(owner, piece.getId(), new InsertBars(4, 5, 2));
    assertEquals(10, afterInsert.getTotalBars());
    assertEquals(7, afterInsert.getSections().get(1).getStartBar());
    assertEquals(10, afterInsert.getSections().get(1).getEndBar());
    assertEquals(7, afterInsert.getRepeatRules().getFirst().getStartBar());
    assertEquals(10, afterInsert.getRepeatRules().getFirst().getEndBar());
    assertEquals(10, afterInsert.getPauseRules().getFirst().getAfterBar());

    PieceStructureDto afterDelete =
        commandService.applyCommand(owner, piece.getId(), new DeleteBars(5, 5, 2));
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

    commandService.applyCommand(owner, piece.getId(), new SetTotalBars(0, 4));
    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()), 1, PieceStructureUpdatedEvent.class, e -> {});

    assertThrows(
        BadRequestException.class,
        () -> commandService.applyCommand(owner, piece.getId(), new SetTotalBars(0, 8)));

    assertThrows(
        InsufficientPermissionException.class,
        () -> commandService.applyCommand(outsider, piece.getId(), new SetTotalBars(1, 8)));
  }

  @Test
  void testUpsertMeterChangeBeatPatternValidationAndPersistence() {
    User owner = createUser("owner");
    PieceDto piece = createPiece(owner);

    PieceStructureDto v1 =
        commandService.applyCommand(owner, piece.getId(), new SetTotalBars(0, 8));
    UUID initialMeterId = v1.getMeterChanges().getFirst().getId();

    // Valid 6/8 pattern with accents, silence, and dotted quarter BPM display unit
    PieceStructureDto v2 =
        commandService.applyCommand(
            owner,
            piece.getId(),
            new UpsertMeterChange(
                1, initialMeterId, 1, 6, 8, "B--x--", BpmDisplayUnit.DOTTED_QUARTER));
    assertEquals("B--x--", v2.getMeterChanges().getFirst().getBeatPattern());
    assertEquals(
        BpmDisplayUnit.DOTTED_QUARTER, v2.getMeterChanges().getFirst().getBpmDisplayUnit());

    // Valid 4/4 pattern at bar 5 with accented half and null bpmDisplayUnit
    PieceStructureDto v3 =
        commandService.applyCommand(
            owner, piece.getId(), new UpsertMeterChange(2, null, 5, 4, 4, "BxXx", null));
    assertEquals(2, v3.getMeterChanges().size());
    assertEquals("BxXx", v3.getMeterChanges().get(1).getBeatPattern());
    assertNull(v3.getMeterChanges().get(1).getBpmDisplayUnit());

    // Null beatPattern is allowed (uses frontend default)
    PieceStructureDto v4 =
        commandService.applyCommand(
            owner,
            piece.getId(),
            new UpsertMeterChange(
                3, v3.getMeterChanges().get(1).getId(), 5, 4, 4, null, BpmDisplayUnit.HALF));
    assertNull(v4.getMeterChanges().get(1).getBeatPattern());
    assertEquals(BpmDisplayUnit.HALF, v4.getMeterChanges().get(1).getBpmDisplayUnit());

    // Wrong length rejected
    assertThrows(
        BadRequestException.class,
        () ->
            commandService.applyCommand(
                owner, piece.getId(), new UpsertMeterChange(4, null, 7, 4, 4, "Bxx", null)));

    // Invalid character rejected
    assertThrows(
        BadRequestException.class,
        () ->
            commandService.applyCommand(
                owner, piece.getId(), new UpsertMeterChange(4, null, 7, 4, 4, "BxxZ", null)));

    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()), 4, PieceStructureUpdatedEvent.class, e -> {});
  }
}
