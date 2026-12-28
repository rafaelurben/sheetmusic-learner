/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static org.junit.jupiter.api.Assertions.*;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceCreateRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceMetadataDto;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.InsufficientPermissionException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralPieceMetadataUpdatedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralPieceNowAvailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralPieceNowUnavailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PermissionAddedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PermissionRemovedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PermissionUpdatedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PieceMetadataUpdatedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.UserPiecePermissionUpdatedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PermissionAddRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PermissionRemoveRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PermissionUpdateRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PieceUpdateRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.model.*;
import ch.rafaelurben.sheetmusiclearner.backend.repository.*;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.BaseSpringBootTest;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.TestUsers;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class PieceServiceTest extends BaseSpringBootTest {

  @Autowired private PieceRepository pieceRepository;
  @Autowired private PermissionRepository permissionRepository;
  @Autowired private RoomRepository roomRepository;
  @Autowired private RoomUserRepository roomUserRepository;
  @Autowired private UserRepository userRepository;

  @Autowired private PieceServiceImpl pieceService;

  @Test
  void testGetAllAvailablePieces() {
    User user = persistUser();
    User user2 = persistUser();

    // Piece A: public + discoverable
    Piece pieceA = persistPiece(true, true);
    // Piece B: private with permission
    Piece pieceB = persistPiece(false, false);
    persistPermission(pieceB, user, PermissionType.EDITOR);
    // Piece C: public + not discoverable (unlisted, no permission)
    Piece pieceC = persistPiece(true, false);
    // Piece D: private without permission
    Piece pieceD = persistPiece(false, false);
    persistPermission(pieceD, user2, PermissionType.OWNER);
    // Piece E: public + not discoverable with permission
    Piece pieceE = persistPiece(true, false);
    persistPermission(pieceE, user, PermissionType.READER);
    // Piece F: public + discoverable with explicit OWNER permission
    Piece pieceF = persistPiece(true, true);
    persistPermission(pieceF, user, PermissionType.OWNER);

    var result = pieceService.getAllAccessiblePieces(user);

    Map<UUID, PieceMetadataDto> byId =
        result.stream().collect(Collectors.toMap(PieceMetadataDto::getId, p -> p));
    assertTrue(
        byId.keySet()
            .containsAll(Set.of(pieceA.getId(), pieceB.getId(), pieceE.getId(), pieceF.getId())));
    assertFalse(byId.containsKey(pieceC.getId()));
    assertFalse(byId.containsKey(pieceD.getId()));
    assertNull(byId.get(pieceA.getId()).getUserPermissionType());
    assertEquals(PermissionType.EDITOR, byId.get(pieceB.getId()).getUserPermissionType());
    assertEquals(PermissionType.READER, byId.get(pieceE.getId()).getUserPermissionType());
    assertEquals(PermissionType.OWNER, byId.get(pieceF.getId()).getUserPermissionType());
  }

  @Test
  void testCreatePieceWithoutBpmRangeSucceeds() {
    User user = persistUser();

    PieceCreateRequestDto request =
        PieceCreateRequestDto.builder()
            .title("No BPM Piece")
            .composer("Composer")
            .year("2026")
            .description("Description")
            .difficulty("Easy")
            .isPublic(false)
            .isDiscoverable(false)
            .build();

    PieceDto created = pieceService.createPiece(user, request);

    assertNotNull(created.getId());
    assertNull(created.getBpmRange());

    getMessageAsserter()
        .assertSendToUser(
            user.getId(),
            GeneralPieceNowAvailableEvent.class,
            payload -> assertNull(payload.piece().getBpmRange()));
  }

  @Test
  void testEnsureReadableByUserPublicDiscoverablePieceDoesNotThrow() {
    User user = persistUser();
    Piece piece = persistPiece(true, true);

    assertDoesNotThrow(() -> pieceService.ensureReadableByUser(user, piece.getId()));
  }

  @Test
  void testEnsureReadableByUserPublicUnlistedPieceDoesNotThrow() {
    User user = persistUser();
    Piece piece = persistPiece(true, false);

    assertDoesNotThrow(() -> pieceService.ensureReadableByUser(user, piece.getId()));
  }

  @Test
  void testEnsureReadableByUserPrivatePieceWithPermissionDoesNotThrow() {
    User user = persistUser();
    Piece piece = persistPiece(false, false);
    persistPermission(piece, user, PermissionType.READER);

    assertDoesNotThrow(() -> pieceService.ensureReadableByUser(user, piece.getId()));
  }

  @Test
  void testEnsureReadableByUserPrivatePieceWithRoomMembershipDoesNotThrow() {
    User user = persistUser();
    Piece piece = persistPiece(false, false);

    Room room =
        roomRepository.saveAndFlush(
            Room.builder().title("Room").piece(piece).roomUsers(List.of()).build());
    persistRoomUser(room, user);

    assertDoesNotThrow(() -> pieceService.ensureReadableByUser(user, piece.getId()));
  }

  @Test
  void testEnsureReadableByUserPrivatePieceNoPermissionThrows() {
    User user = persistUser();
    Piece piece = persistPiece(false, false);
    UUID pieceId = piece.getId();

    assertThrows(
        InsufficientPermissionException.class,
        () -> pieceService.ensureReadableByUser(user, pieceId));
  }

  @Test
  void testCreatePiecePublicDiscoverable() {
    User user = persistUser();
    PieceCreateRequestDto createRequestDto = createPieceCreateRequest(true, true);

    var created = pieceService.createPiece(user, createRequestDto);

    PieceDto piece = pieceService.getPieceById(user, created.getId());
    assertTrue(piece.getIsPublic());
    assertTrue(piece.getIsDiscoverable());
    assertEquals(createRequestDto.getTitle(), piece.getTitle());

    PiecePermission permission =
        permissionRepository.findByPieceIdAndUserId(created.getId(), user.getId()).orElseThrow();
    assertEquals(PermissionType.OWNER, permission.getPermissionType());

    getMessageAsserter()
        .assertSend(
            Destinations.topicGeneral(),
            GeneralPieceNowAvailableEvent.class,
            payload -> {
              assertEquals(created.getId(), payload.piece().getId());
              assertNull(payload.piece().getUserPermissionType());
            });
    getMessageAsserter()
        .assertSendToUser(
            user.getId(),
            GeneralPieceNowAvailableEvent.class,
            payload -> {
              assertEquals(created.getId(), payload.piece().getId());
              assertEquals(PermissionType.OWNER, payload.piece().getUserPermissionType());
            });
  }

  @Test
  void testCreatePiecePublicUnlisted() {
    User user = persistUser();
    PieceCreateRequestDto createRequestDto = createPieceCreateRequest(true, false);

    var created = pieceService.createPiece(user, createRequestDto);

    PieceDto piece = pieceService.getPieceById(user, created.getId());
    assertTrue(piece.getIsPublic());
    assertFalse(piece.getIsDiscoverable());

    getMessageAsserter()
        .assertSendToUser(
            user.getId(),
            GeneralPieceNowAvailableEvent.class,
            payload -> {
              assertEquals(created.getId(), payload.piece().getId());
              assertEquals(PermissionType.OWNER, payload.piece().getUserPermissionType());
            });
  }

  @Test
  void testCreatePiecePrivate() {
    User user = persistUser();
    PieceCreateRequestDto createRequestDto = createPieceCreateRequest(false, false);

    var created = pieceService.createPiece(user, createRequestDto);

    PieceDto piece = pieceService.getPieceById(user, created.getId());
    assertFalse(piece.getIsPublic());
    assertFalse(piece.getIsDiscoverable());
    assertEquals(createRequestDto.getTitle(), piece.getTitle());

    PiecePermission permission =
        permissionRepository.findByPieceIdAndUserId(created.getId(), user.getId()).orElseThrow();
    assertEquals(PermissionType.OWNER, permission.getPermissionType());

    getMessageAsserter()
        .assertSendToUser(
            user.getId(),
            GeneralPieceNowAvailableEvent.class,
            payload -> {
              assertEquals(created.getId(), payload.piece().getId());
              assertEquals(PermissionType.OWNER, payload.piece().getUserPermissionType());
            });
  }

  @Test
  void testCreatePieceDiscoverableWithoutPublicThrows() {
    User user = persistUser();
    PieceCreateRequestDto createRequestDto = createPieceCreateRequest(false, true);

    assertThrows(BadRequestException.class, () -> pieceService.createPiece(user, createRequestDto));
  }

  @Test
  void testUpdatePieceDiscoverableToDiscoverable() {
    User user = persistUser();
    Piece piece = persistPiece(true, true);
    persistPermission(piece, user, PermissionType.OWNER);

    pieceService.updatePiece(user, piece.getId(), createUpdateRequest(true, true));

    PieceDto updated = pieceService.getPieceById(user, piece.getId());
    assertEquals("Updated title", updated.getTitle());
    assertTrue(updated.getIsPublic());
    assertTrue(updated.getIsDiscoverable());

    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()),
            PieceMetadataUpdatedEvent.class,
            payload -> assertEquals(piece.getId(), payload.piece().getId()));
    getMessageAsserter()
        .assertSend(
            Destinations.topicGeneral(),
            GeneralPieceMetadataUpdatedEvent.class,
            payload -> assertEquals(piece.getId(), payload.piece().getId()));
  }

  @Test
  void testUpdatePiecePrivateToPrivate() {
    User owner = persistUser();
    User collaborator = persistUser();
    Piece piece = persistPiece(false, false);
    persistPermission(piece, owner, PermissionType.OWNER);
    persistPermission(piece, collaborator, PermissionType.EDITOR);

    pieceService.updatePiece(owner, piece.getId(), createUpdateRequest(false, false));

    PieceDto updated = pieceService.getPieceById(owner, piece.getId());
    assertEquals("Updated title", updated.getTitle());
    assertFalse(updated.getIsPublic());
    assertFalse(updated.getIsDiscoverable());

    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()),
            PieceMetadataUpdatedEvent.class,
            payload -> assertEquals(piece.getId(), payload.piece().getId()));
    getMessageAsserter()
        .assertSendToUsers(
            Set.of(owner.getId(), collaborator.getId()),
            GeneralPieceMetadataUpdatedEvent.class,
            payload -> assertEquals(piece.getId(), payload.piece().getId()));
  }

  @Test
  void testUpdatePieceUnlistedToDiscoverable() {
    User owner = persistUser();
    User collaborator = persistUser();
    Piece piece = persistPiece(true, false);
    persistPermission(piece, owner, PermissionType.OWNER);
    persistPermission(piece, collaborator, PermissionType.READER);

    pieceService.updatePiece(owner, piece.getId(), createUpdateRequest(true, true));

    PieceDto updated = pieceService.getPieceById(owner, piece.getId());
    assertEquals("Updated title", updated.getTitle());
    assertTrue(updated.getIsPublic());
    assertTrue(updated.getIsDiscoverable());

    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()),
            PieceMetadataUpdatedEvent.class,
            payload -> assertEquals(piece.getId(), payload.piece().getId()));
    getMessageAsserter()
        .assertSend(
            Destinations.topicGeneral(),
            GeneralPieceNowAvailableEvent.class,
            payload -> assertEquals(piece.getId(), payload.piece().getId()));
    getMessageAsserter()
        .assertSendToUsers(
            Set.of(owner.getId(), collaborator.getId()),
            GeneralPieceMetadataUpdatedEvent.class,
            payload -> assertEquals(piece.getId(), payload.piece().getId()));
  }

  @Test
  void testUpdatePieceDiscoverableToUnlisted() {
    User owner = persistUser();
    User collaborator = persistUser();
    Piece piece = persistPiece(true, true);
    persistPermission(piece, owner, PermissionType.OWNER);
    persistPermission(piece, collaborator, PermissionType.EDITOR);

    pieceService.updatePiece(owner, piece.getId(), createUpdateRequest(true, false));

    PieceDto updated = pieceService.getPieceById(owner, piece.getId());
    assertEquals("Updated title", updated.getTitle());
    assertTrue(updated.getIsPublic());
    assertFalse(updated.getIsDiscoverable());

    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()),
            PieceMetadataUpdatedEvent.class,
            payload -> assertEquals(piece.getId(), payload.piece().getId()));
    getMessageAsserter()
        .assertSend(
            Destinations.topicGeneral(),
            GeneralPieceNowUnavailableEvent.class,
            payload -> assertEquals(piece.getId(), payload.pieceId()));
    getMessageAsserter()
        .assertSendToUser(
            owner.getId(),
            GeneralPieceNowAvailableEvent.class,
            payload -> {
              assertEquals(piece.getId(), payload.piece().getId());
              assertEquals(PermissionType.OWNER, payload.piece().getUserPermissionType());
            });
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            GeneralPieceNowAvailableEvent.class,
            payload -> {
              assertEquals(piece.getId(), payload.piece().getId());
              assertEquals(PermissionType.EDITOR, payload.piece().getUserPermissionType());
            });
  }

  @Test
  void testDiscoverablePieceAddAndUpdatePermissionNotifiesUserQueue() {
    User owner = persistUser();
    User collaborator = persistUser();
    Piece piece = persistPiece(true, true);
    persistPermission(piece, owner, PermissionType.OWNER);

    pieceService.addPermission(
        owner,
        piece.getId(),
        new PermissionAddRequestDto(collaborator.getId(), PermissionType.READER));
    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()),
            PermissionAddedEvent.class,
            payload -> assertEquals(collaborator.getId(), payload.user().getId()));
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            GeneralPieceNowAvailableEvent.class,
            payload -> {
              assertEquals(piece.getId(), payload.piece().getId());
              assertEquals(PermissionType.READER, payload.piece().getUserPermissionType());
            });

    pieceService.updatePermission(
        owner,
        piece.getId(),
        new PermissionUpdateRequestDto(collaborator.getId(), PermissionType.EDITOR));
    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()),
            PermissionUpdatedEvent.class,
            payload -> assertEquals(PermissionType.EDITOR, payload.permissionType()));
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            UserPiecePermissionUpdatedEvent.class,
            payload -> {
              assertEquals(piece.getId(), payload.pieceId());
              assertEquals(PermissionType.EDITOR, payload.userPermissionType());
            });
  }

  @Test
  void testDiscoverablePieceRemovePermissionClearsUserPermission() {
    User owner = persistUser();
    User collaborator = persistUser();
    Piece piece = persistPiece(true, true);
    persistPermission(piece, owner, PermissionType.OWNER);
    persistPermission(piece, collaborator, PermissionType.EDITOR);

    pieceService.removePermission(
        owner, piece.getId(), new PermissionRemoveRequestDto(collaborator.getId()));
    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(piece.getId()),
            PermissionRemovedEvent.class,
            payload -> assertEquals(collaborator.getId(), payload.userId()));
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            UserPiecePermissionUpdatedEvent.class,
            payload -> {
              assertEquals(piece.getId(), payload.pieceId());
              assertNull(payload.userPermissionType());
            });
  }

  @Test
  void testUpdatePieceDiscoverableWithoutPublicThrows() {
    User owner = persistUser();
    Piece piece = persistPiece(true, true);
    persistPermission(piece, owner, PermissionType.OWNER);

    assertThrows(
        BadRequestException.class,
        () -> pieceService.updatePiece(owner, piece.getId(), createUpdateRequest(false, true)));
  }

  // Helper methods

  private User persistUser() {
    return userRepository.saveAndFlush(TestUsers.createUser(UUID.randomUUID()));
  }

  private Piece persistPiece(boolean isPublic, boolean isDiscoverable) {
    return pieceRepository.saveAndFlush(
        Piece.builder()
            .title("Piece")
            .composer("Composer")
            .year("2026")
            .description("Description")
            .difficulty("Easy")
            .bpmRange("60-80")
            .isPublic(isPublic)
            .isDiscoverable(isDiscoverable)
            .build());
  }

  private void persistPermission(Piece piece, User user, PermissionType permissionType) {
    permissionRepository.saveAndFlush(
        PiecePermission.builder().piece(piece).user(user).permissionType(permissionType).build());
  }

  private void persistRoomUser(Room room, User user) {
    roomUserRepository.saveAndFlush(RoomUser.builder().room(room).user(user).build());
  }

  private static PieceCreateRequestDto createPieceCreateRequest(
      boolean isPublic, boolean isDiscoverable) {
    return PieceCreateRequestDto.builder()
        .title("Title")
        .composer("Composer")
        .year("2026")
        .description("Description")
        .difficulty("Easy")
        .bpmRange("60-80")
        .isPublic(isPublic)
        .isDiscoverable(isDiscoverable)
        .build();
  }

  private static PieceUpdateRequestDto createUpdateRequest(
      boolean isPublic, boolean isDiscoverable) {
    return new PieceUpdateRequestDto(
        "Updated title",
        "Updated composer",
        "2026",
        "Updated description",
        "Medium",
        "70-90",
        isPublic,
        isDiscoverable);
  }
}
