/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static org.junit.jupiter.api.Assertions.*;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.*;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralPieceNowAvailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralPieceNowUnavailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralRoomNowAvailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralRoomNowUnavailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PieceDeletedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.RoomDeletedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.sync.controller.AdminController;
import ch.rafaelurben.sheetmusiclearner.backend.model.PieceStructure;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.MeterChange;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.PieceStructureDocument;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.TempoEvent;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.VisualSection;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PieceStructureRepository;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.BaseSpringBootTest;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.TestUsers;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;

class AdminServiceTest extends BaseSpringBootTest {

  @Autowired private AdminController adminController;
  @Autowired private PieceStructureRepository pieceStructureRepository;
  @Autowired private AdminService adminService;
  @Autowired private PieceService pieceService;
  @Autowired private RoomService roomService;
  @Autowired private UserService userService;

  private User createAndSyncUser() {
    User user = TestUsers.createUser(UUID.randomUUID());
    return TestUsers.runAs(user, () -> userService.syncCurrentUserEntity());
  }

  private PieceCreateRequestDto privatePieceRequest(String title) {
    return PieceCreateRequestDto.builder()
        .title(title)
        .composer("Composer")
        .year("2026")
        .description("Private description")
        .difficulty("Medium")
        .bpmRange("80-120")
        .isPublic(false)
        .isDiscoverable(false)
        .build();
  }

  private RoomCreateRequestDto privateRoomRequest(String title, UUID pieceId) {
    return RoomCreateRequestDto.builder()
        .title(title)
        .pieceId(pieceId)
        .isPublic(false)
        .isDiscoverable(false)
        .build();
  }

  @Test
  void testNonAdminCannotAccessAdminEndpoints() {
    User regularUser = createAndSyncUser();
    TestUsers.setCurrentUser(regularUser);

    assertThrows(AccessDeniedException.class, () -> adminController.adminGetUsers());
    assertThrows(AccessDeniedException.class, () -> adminController.adminGetPieces());
    assertThrows(AccessDeniedException.class, () -> adminController.adminGetRooms());
    assertThrows(AccessDeniedException.class, () -> adminController.adminGetRestorablePieces());
    assertThrows(AccessDeniedException.class, () -> adminController.adminGetRestorableRooms());
    assertThrows(
        AccessDeniedException.class, () -> adminController.adminRestorePiece(UUID.randomUUID()));
    assertThrows(
        AccessDeniedException.class, () -> adminController.adminRestoreRoom(UUID.randomUUID()));
  }

  @Test
  void testAdminCanListAllUsersPiecesAndRooms() {
    User regularUser = createAndSyncUser();
    User adminUser = createAndSyncUser();

    TestUsers.setCurrentUser(regularUser);
    PieceDto privatePiece =
        pieceService.createPiece(regularUser, privatePieceRequest("Secret Piece"));
    RoomDto privateRoom =
        roomService.createRoom(
            regularUser, privateRoomRequest("Secret Room", privatePiece.getId()));
    getMessageAsserter()
        .assertSendToUser(
            regularUser.getId(),
            GeneralPieceNowAvailableEvent.class,
            event -> assertEquals(privatePiece.getId(), event.piece().getId()));
    getMessageAsserter()
        .assertSendToUser(
            regularUser.getId(),
            GeneralRoomNowAvailableEvent.class,
            event -> assertEquals(privateRoom.getId(), event.room().getId()));

    TestUsers.setCurrentAdminUser(adminUser);

    List<UserDto> users = adminController.adminGetUsers();
    assertTrue(users.stream().anyMatch(u -> u.getId().equals(regularUser.getId())));
    assertTrue(users.stream().anyMatch(u -> u.getId().equals(adminUser.getId())));

    List<PieceMetadataDto> pieces = adminController.adminGetPieces();
    assertTrue(pieces.stream().anyMatch(p -> p.getId().equals(privatePiece.getId())));

    List<RoomMetadataDto> rooms = adminController.adminGetRooms();
    assertTrue(rooms.stream().anyMatch(r -> r.getId().equals(privateRoom.getId())));
  }

  @Test
  void testListAndRestoreDeletedPiece() {
    User owner = createAndSyncUser();
    User adminUser = createAndSyncUser();

    TestUsers.setCurrentUser(owner);
    PieceDto created = pieceService.createPiece(owner, privatePieceRequest("Restorable Piece"));
    PieceStructure structure = pieceStructureRepository.findById(created.getId()).orElseThrow();
    structure.setStructure(
        PieceStructureDocument.builder()
            .totalBars(8)
            .meterChanges(
                new java.util.ArrayList<>(
                    List.of(
                        MeterChange.builder()
                            .id(java.util.UUID.randomUUID())
                            .startBar(1)
                            .numerator(4)
                            .denominator(4)
                            .build())))
            .tempoEvents(
                new java.util.ArrayList<>(
                    List.of(
                        TempoEvent.builder()
                            .id(java.util.UUID.randomUUID())
                            .type(
                                ch.rafaelurben.sheetmusiclearner.backend.api.dto.TempoEventType.SET)
                            .startBar(1)
                            .startBeat(1.0)
                            .targetBpm(120.0)
                            .build())))
            .sections(
                new java.util.ArrayList<>(
                    List.of(
                        VisualSection.builder()
                            .id(java.util.UUID.randomUUID())
                            .position(0)
                            .name("Intro")
                            .startBar(1)
                            .endBar(8)
                            .posX1(0f)
                            .posY1(0f)
                            .posX2(1f)
                            .posY2(1f)
                            .build())))
            .build());
    structure.setVersion(1);
    pieceStructureRepository.saveAndFlush(structure);
    getMessageAsserter()
        .assertSendToUser(
            owner.getId(),
            GeneralPieceNowAvailableEvent.class,
            event -> assertEquals(created.getId(), event.piece().getId()));

    pieceService.deletePiece(owner, created.getId());
    getMessageAsserter()
        .assertSendToUsers(
            Set.of(owner.getId()),
            GeneralPieceNowUnavailableEvent.class,
            event -> assertEquals(created.getId(), event.pieceId()));
    getMessageAsserter()
        .assertSend(Destinations.topicPiece(created.getId()), PieceDeletedEvent.class, e -> {});

    TestUsers.setCurrentAdminUser(adminUser);

    List<RestorablePieceDto> restorable = adminController.adminGetRestorablePieces();
    RestorablePieceDto entry =
        restorable.stream()
            .filter(p -> p.getId().equals(created.getId()))
            .findFirst()
            .orElseThrow();
    assertEquals("Restorable Piece", entry.getTitle());
    assertNotNull(entry.getDeletedAt());
    assertNotNull(entry.getDeletedBy());
    assertEquals(owner.getId(), entry.getDeletedBy().getId());

    PieceMetadataDto restored = adminController.adminRestorePiece(created.getId());
    assertEquals(created.getId(), restored.getId());
    assertEquals("Restorable Piece", restored.getTitle());

    getMessageAsserter()
        .assertSendToUser(
            owner.getId(),
            2,
            GeneralPieceNowAvailableEvent.class,
            event -> {
              assertEquals(created.getId(), event.piece().getId());
              assertEquals(PermissionType.OWNER, event.piece().getUserPermissionType());
            });

    // No longer in restorable list
    assertTrue(
        adminController.adminGetRestorablePieces().stream()
            .noneMatch(p -> p.getId().equals(created.getId())));

    // Owner still has access and structure/sections are preserved
    TestUsers.setCurrentUser(owner);
    PieceDto fetched = pieceService.getPieceById(owner, created.getId());
    assertEquals("Restorable Piece", fetched.getTitle());
    assertEquals(8, fetched.getStructure().getTotalBars());
    assertEquals(1, fetched.getStructure().getSections().size());
    assertEquals("Intro", fetched.getStructure().getSections().getFirst().getName());
  }

  @Test
  void testListAndRestoreDeletedRoomWithDeletedPiece() {
    User owner = createAndSyncUser();
    User adminUser = createAndSyncUser();

    TestUsers.setCurrentUser(owner);
    PieceDto piece = pieceService.createPiece(owner, privatePieceRequest("Temp Piece"));
    RoomDto room =
        roomService.createRoom(owner, privateRoomRequest("Restorable Room", piece.getId()));
    getMessageAsserter()
        .assertSendToUser(
            owner.getId(),
            GeneralPieceNowAvailableEvent.class,
            event -> assertEquals(piece.getId(), event.piece().getId()));
    getMessageAsserter()
        .assertSendToUser(
            owner.getId(),
            GeneralRoomNowAvailableEvent.class,
            event -> assertEquals(room.getId(), event.room().getId()));

    roomService.deleteRoom(owner, room.getId());
    getMessageAsserter()
        .assertSendToUsers(
            Set.of(owner.getId()),
            GeneralRoomNowUnavailableEvent.class,
            event -> assertEquals(room.getId(), event.roomId()));
    getMessageAsserter()
        .assertSend(Destinations.topicRoom(room.getId()), RoomDeletedEvent.class, e -> {});

    // Also delete the referenced piece before restoring the room
    pieceService.deletePiece(owner, piece.getId());
    getMessageAsserter()
        .assertSendToUsers(
            Set.of(owner.getId()),
            GeneralPieceNowUnavailableEvent.class,
            event -> assertEquals(piece.getId(), event.pieceId()));
    getMessageAsserter()
        .assertSend(Destinations.topicPiece(piece.getId()), PieceDeletedEvent.class, e -> {});

    TestUsers.setCurrentAdminUser(adminUser);

    List<RestorableRoomDto> restorable = adminController.adminGetRestorableRooms();
    RestorableRoomDto entry =
        restorable.stream().filter(r -> r.getId().equals(room.getId())).findFirst().orElseThrow();
    assertEquals("Restorable Room", entry.getTitle());
    assertEquals(piece.getId(), entry.getPieceId());
    assertEquals(owner.getId(), entry.getDeletedBy().getId());

    RoomMetadataDto restored = adminController.adminRestoreRoom(room.getId());
    assertEquals(room.getId(), restored.getId());
    assertEquals("Restorable Room", restored.getTitle());
    // Piece is deleted, so restored room must clear pieceId rather than failing FK constraint
    assertNull(restored.getPieceId());

    getMessageAsserter()
        .assertSendToUser(
            owner.getId(),
            2,
            GeneralRoomNowAvailableEvent.class,
            event -> {
              assertEquals(room.getId(), event.room().getId());
              assertEquals(PermissionType.OWNER, event.room().getUserPermissionType());
            });

    assertTrue(
        adminController.adminGetRestorableRooms().stream()
            .noneMatch(r -> r.getId().equals(room.getId())));

    TestUsers.setCurrentUser(owner);
    RoomDto fetched = roomService.getRoomById(owner, room.getId());
    assertEquals("Restorable Room", fetched.getTitle());
    assertFalse(fetched.getPlaying());
  }

  @Test
  void testRestoreNonExistentOrActiveEntitiesThrows() {
    User owner = createAndSyncUser();
    User adminUser = createAndSyncUser();

    TestUsers.setCurrentUser(owner);
    PieceDto activePiece = pieceService.createPiece(owner, privatePieceRequest("Active Piece"));
    RoomDto activeRoom = roomService.createRoom(owner, privateRoomRequest("Active Room", null));
    getMessageAsserter()
        .assertSendToUser(
            owner.getId(),
            GeneralPieceNowAvailableEvent.class,
            event -> assertEquals(activePiece.getId(), event.piece().getId()));
    getMessageAsserter()
        .assertSendToUser(
            owner.getId(),
            GeneralRoomNowAvailableEvent.class,
            event -> assertEquals(activeRoom.getId(), event.room().getId()));

    TestUsers.setCurrentAdminUser(adminUser);

    assertThrows(
        BadRequestException.class, () -> adminService.restorePiece(adminUser, activePiece.getId()));
    assertThrows(
        BadRequestException.class, () -> adminService.restoreRoom(adminUser, activeRoom.getId()));
    assertThrows(
        ObjectNotFoundException.class,
        () -> adminService.restorePiece(adminUser, UUID.randomUUID()));
    assertThrows(
        ObjectNotFoundException.class,
        () -> adminService.restoreRoom(adminUser, UUID.randomUUID()));
  }
}
