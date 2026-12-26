/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static org.junit.jupiter.api.Assertions.*;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RoomCreateRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RoomDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RoomMetadataDto;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.InsufficientPermissionException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.*;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.*;
import ch.rafaelurben.sheetmusiclearner.backend.model.Piece;
import ch.rafaelurben.sheetmusiclearner.backend.model.Room;
import ch.rafaelurben.sheetmusiclearner.backend.model.RoomPermission;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PermissionRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PieceRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.RoomRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.UserRepository;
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

class RoomServiceTest extends BaseSpringBootTest {

  @Autowired private RoomRepository roomRepository;
  @Autowired private PieceRepository pieceRepository;
  @Autowired private PermissionRepository permissionRepository;
  @Autowired private UserRepository userRepository;

  @Autowired private RoomServiceImpl roomService;

  @Test
  void testGetAllAvailableRooms() {
    User user = persistUser();
    User otherUser = persistUser();

    Room discoverable = persistRoom("Discoverable", true, true);
    Room unlistedNoPerm = persistRoom("Unlisted", true, false);
    Room unlistedWithPerm = persistRoom("Unlisted Permitted", true, false);
    persistRoomPermission(unlistedWithPerm, user, PermissionType.READER);
    Room privateWithPerm = persistRoom("Private Permitted", false, false);
    persistRoomPermission(privateWithPerm, user, PermissionType.EDITOR);
    Room privateNoPerm = persistRoom("Private Other", false, false);
    persistRoomPermission(privateNoPerm, otherUser, PermissionType.OWNER);
    Room discoverableWithOwner = persistRoom("Discoverable Owned", true, true);
    persistRoomPermission(discoverableWithOwner, user, PermissionType.OWNER);

    Map<UUID, RoomMetadataDto> byId =
        roomService.getAllAvailableRooms(user).stream()
            .collect(Collectors.toMap(RoomMetadataDto::getId, r -> r));

    assertTrue(
        byId.keySet()
            .containsAll(
                Set.of(
                    discoverable.getId(),
                    unlistedWithPerm.getId(),
                    privateWithPerm.getId(),
                    discoverableWithOwner.getId())));
    assertFalse(byId.containsKey(unlistedNoPerm.getId()));
    assertFalse(byId.containsKey(privateNoPerm.getId()));
    assertNull(byId.get(discoverable.getId()).getUserPermissionType());
    assertEquals(PermissionType.READER, byId.get(unlistedWithPerm.getId()).getUserPermissionType());
    assertEquals(PermissionType.EDITOR, byId.get(privateWithPerm.getId()).getUserPermissionType());
    assertEquals(
        PermissionType.OWNER, byId.get(discoverableWithOwner.getId()).getUserPermissionType());
  }

  @Test
  void testReadAndChatAuthorization() {
    User user = persistUser();
    Room unlisted = persistRoom("Unlisted", true, false);
    Room privateRoom = persistRoom("Private", false, false);

    assertDoesNotThrow(() -> roomService.ensureReadableByUser(user, unlisted.getId()));
    assertDoesNotThrow(() -> roomService.getRoomById(user, unlisted.getId()));

    roomService.sendChatMessage(
        user, unlisted.getId(), new RoomChatMessageRequestDto("hello room"));
    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(unlisted.getId()),
            RoomChatMessageEvent.class,
            payload -> assertEquals("hello room", payload.content()));

    assertThrows(
        InsufficientPermissionException.class,
        () -> roomService.ensureReadableByUser(user, privateRoom.getId()));
    assertThrows(
        InsufficientPermissionException.class,
        () -> roomService.getRoomById(user, privateRoom.getId()));
    assertThrows(
        InsufficientPermissionException.class,
        () ->
            roomService.sendChatMessage(
                user, privateRoom.getId(), new RoomChatMessageRequestDto("nope")));
  }

  @Test
  void testCreateRoomPublicUnlisted() {
    User owner = persistUser();
    RoomCreateRequestDto request =
        RoomCreateRequestDto.builder()
            .title("Practice Room")
            .isPublic(true)
            .isDiscoverable(false)
            .build();

    RoomDto created = roomService.createRoom(owner, request);

    assertTrue(created.getIsPublic());
    assertFalse(created.getIsDiscoverable());
    assertEquals(
        PermissionType.OWNER,
        permissionRepository
            .findByRoomIdAndUserId(created.getId(), owner.getId())
            .orElseThrow()
            .getPermissionType());

    getMessageAsserter()
        .assertSendToUser(
            owner.getId(),
            GeneralRoomNowAvailableEvent.class,
            payload -> {
              assertEquals(created.getId(), payload.room().getId());
              assertEquals(PermissionType.OWNER, payload.room().getUserPermissionType());
            });
  }

  @Test
  void testCreateRoomDiscoverableAndInvalidVisibility() {
    User owner = persistUser();
    RoomCreateRequestDto discoverableRequest =
        RoomCreateRequestDto.builder()
            .title("Public Room")
            .isPublic(true)
            .isDiscoverable(true)
            .build();

    RoomDto created = roomService.createRoom(owner, discoverableRequest);
    assertTrue(created.getIsDiscoverable());

    getMessageAsserter()
        .assertSend(
            Destinations.topicGeneral(),
            GeneralRoomNowAvailableEvent.class,
            payload -> {
              assertEquals(created.getId(), payload.room().getId());
              assertNull(payload.room().getUserPermissionType());
            });
    getMessageAsserter()
        .assertSendToUser(
            owner.getId(),
            GeneralRoomNowAvailableEvent.class,
            payload -> {
              assertEquals(created.getId(), payload.room().getId());
              assertEquals(PermissionType.OWNER, payload.room().getUserPermissionType());
            });

    RoomCreateRequestDto invalidRequest =
        RoomCreateRequestDto.builder()
            .title("Invalid")
            .isPublic(false)
            .isDiscoverable(true)
            .build();
    assertThrows(BadRequestException.class, () -> roomService.createRoom(owner, invalidRequest));
  }

  @Test
  void testUpdateRoomByEditorAndReader() {
    User owner = persistUser();
    User editor = persistUser();
    User reader = persistUser();
    Room room = persistRoom("Room", true, false);
    persistRoomPermission(room, owner, PermissionType.OWNER);
    persistRoomPermission(room, editor, PermissionType.EDITOR);
    persistRoomPermission(room, reader, PermissionType.READER);

    // Editor can rename without changing visibility
    roomService.updateRoom(editor, room.getId(), new RoomUpdateRequestDto("Renamed", true, false));
    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(room.getId()),
            RoomMetadataUpdatedEvent.class,
            payload -> assertEquals("Renamed", payload.room().getTitle()));
    getMessageAsserter()
        .assertSendToUsers(
            Set.of(owner.getId(), editor.getId(), reader.getId()),
            GeneralRoomMetadataUpdatedEvent.class,
            payload -> assertEquals(room.getId(), payload.room().getId()));

    // Editor cannot change visibility
    assertThrows(
        InsufficientPermissionException.class,
        () ->
            roomService.updateRoom(
                editor, room.getId(), new RoomUpdateRequestDto("Renamed", true, true)));

    // Reader cannot rename
    assertThrows(
        InsufficientPermissionException.class,
        () ->
            roomService.updateRoom(
                reader, room.getId(), new RoomUpdateRequestDto("Nope", true, false)));
  }

  @Test
  void testUpdateRoomVisibilityByOwner() {
    User owner = persistUser();
    User editor = persistUser();
    User reader = persistUser();
    Room room = persistRoom("Room", true, false);
    persistRoomPermission(room, owner, PermissionType.OWNER);
    persistRoomPermission(room, editor, PermissionType.EDITOR);
    persistRoomPermission(room, reader, PermissionType.READER);

    // Owner makes room discoverable
    roomService.updateRoom(
        owner, room.getId(), new RoomUpdateRequestDto("Discoverable", true, true));
    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(room.getId()),
            RoomMetadataUpdatedEvent.class,
            payload -> assertTrue(payload.room().getIsDiscoverable()));
    getMessageAsserter()
        .assertSend(
            Destinations.topicGeneral(),
            GeneralRoomNowAvailableEvent.class,
            payload -> assertEquals(room.getId(), payload.room().getId()));
    getMessageAsserter()
        .assertSendToUsers(
            Set.of(owner.getId(), editor.getId(), reader.getId()),
            GeneralRoomMetadataUpdatedEvent.class,
            payload -> assertEquals(room.getId(), payload.room().getId()));

    // Invalid visibility rejected
    assertThrows(
        BadRequestException.class,
        () ->
            roomService.updateRoom(
                owner, room.getId(), new RoomUpdateRequestDto("Bad", false, true)));
  }

  @Test
  void testChangePieceScopesNotificationByDiscoverability() {
    User owner = persistUser();
    User editor = persistUser();
    User reader = persistUser();
    Piece piece = persistPublicPiece();
    Room unlistedRoom = persistRoom("Unlisted", true, false);
    persistRoomPermission(unlistedRoom, owner, PermissionType.OWNER);
    persistRoomPermission(unlistedRoom, editor, PermissionType.EDITOR);
    persistRoomPermission(unlistedRoom, reader, PermissionType.READER);

    assertThrows(
        InsufficientPermissionException.class,
        () ->
            roomService.changePiece(
                reader, unlistedRoom.getId(), new RoomChangePieceRequestDto(piece.getId())));

    roomService.changePiece(
        editor, unlistedRoom.getId(), new RoomChangePieceRequestDto(piece.getId()));

    getMessageAsserter()
        .assertSendToUsers(
            Set.of(owner.getId(), editor.getId(), reader.getId()),
            GeneralRoomMetadataUpdatedEvent.class,
            payload -> assertEquals(piece.getId(), payload.room().getPieceId()));
    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(unlistedRoom.getId()),
            RoomPieceChangedEvent.class,
            payload -> assertEquals(piece.getId(), payload.pieceId()));
  }

  @Test
  void testControlPlaybackConfigAndPermissions() {
    User owner = persistUser();
    User editor = persistUser();
    User reader = persistUser();
    Room room =
        roomRepository.saveAndFlush(
            Room.builder()
                .title("Playback")
                .isPublic(true)
                .isDiscoverable(false)
                .playing(false)
                .tempoMultiplier(1.0f)
                .countIn(false)
                .roomUsers(List.of())
                .build());
    persistRoomPermission(room, owner, PermissionType.OWNER);
    persistRoomPermission(room, editor, PermissionType.EDITOR);
    persistRoomPermission(room, reader, PermissionType.READER);

    assertThrows(
        InsufficientPermissionException.class,
        () ->
            roomService.controlPlaybackConfig(
                reader, room.getId(), new RoomControlPlaybackConfigRequestDto(1.5f, true)));

    roomService.controlPlaybackConfig(
        editor, room.getId(), new RoomControlPlaybackConfigRequestDto(1.25f, true));

    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(room.getId()),
            RoomPlaybackStateChangedEvent.class,
            payload -> {
              assertEquals(1.25f, payload.tempoMultiplier());
              assertTrue(payload.countIn());
            });
  }

  @Test
  void testControlPauseWithSectionPosition() {
    User owner = persistUser();
    Room room =
        roomRepository.saveAndFlush(
            Room.builder()
                .title("Pause Room")
                .isPublic(true)
                .isDiscoverable(false)
                .playing(true)
                .lastPlaySectionPosition(0)
                .roomUsers(List.of())
                .build());
    persistRoomPermission(room, owner, PermissionType.OWNER);

    roomService.controlPause(owner, room.getId(), new RoomControlPauseRequestDto(3));
    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(room.getId()),
            RoomPlaybackStateChangedEvent.class,
            payload -> {
              assertEquals(false, payload.playing());
              assertEquals(3, payload.lastPlaySectionPosition());
            });
  }

  @Test
  void testControlPauseWithoutSectionPosition() {
    User owner = persistUser();
    Room room =
        roomRepository.saveAndFlush(
            Room.builder()
                .title("Pause Room")
                .isPublic(true)
                .isDiscoverable(false)
                .playing(true)
                .lastPlaySectionPosition(2)
                .roomUsers(List.of())
                .build());
    persistRoomPermission(room, owner, PermissionType.OWNER);

    roomService.controlPause(owner, room.getId(), null);
    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(room.getId()),
            RoomPlaybackStateChangedEvent.class,
            payload -> {
              assertEquals(false, payload.playing());
              assertEquals(2, payload.lastPlaySectionPosition());
            });
  }

  @Test
  void testDeleteRoomAndPermissionEndpoints() {
    User owner = persistUser();
    User collaborator = persistUser();
    Room room = persistRoom("Managed Room", false, false);
    persistRoomPermission(room, owner, PermissionType.OWNER);

    roomService.addPermission(
        owner,
        room.getId(),
        new PermissionAddRequestDto(collaborator.getId(), PermissionType.EDITOR));
    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(room.getId()),
            PermissionAddedEvent.class,
            payload -> assertEquals(collaborator.getId(), payload.user().getId()));
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            GeneralRoomNowAvailableEvent.class,
            payload -> {
              assertEquals(room.getId(), payload.room().getId());
              assertEquals(PermissionType.EDITOR, payload.room().getUserPermissionType());
            });

    roomService.updatePermission(
        owner,
        room.getId(),
        new PermissionUpdateRequestDto(collaborator.getId(), PermissionType.READER));
    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(room.getId()),
            PermissionUpdatedEvent.class,
            payload -> assertEquals(PermissionType.READER, payload.permissionType()));
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            UserRoomPermissionUpdatedEvent.class,
            payload -> {
              assertEquals(room.getId(), payload.roomId());
              assertEquals(PermissionType.READER, payload.userPermissionType());
            });

    assertThrows(
        InsufficientPermissionException.class,
        () -> roomService.deleteRoom(collaborator, room.getId()));

    roomService.removePermission(
        owner, room.getId(), new PermissionRemoveRequestDto(collaborator.getId()));
    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(room.getId()),
            PermissionRemovedEvent.class,
            payload -> assertEquals(collaborator.getId(), payload.userId()));
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            GeneralRoomNowUnavailableEvent.class,
            payload -> assertEquals(room.getId(), payload.roomId()));

    roomService.deleteRoom(owner, room.getId());
    assertTrue(roomRepository.findById(room.getId()).isEmpty());
    getMessageAsserter()
        .assertSendToUsers(
            Set.of(owner.getId()),
            GeneralRoomNowUnavailableEvent.class,
            payload -> assertEquals(room.getId(), payload.roomId()));
    getMessageAsserter()
        .assertSend(Destinations.topicRoom(room.getId()), RoomDeletedEvent.class, null);
  }

  @Test
  void testUpdateRoomDiscoverableToUnlistedSendsPerUserPermissions() {
    User owner = persistUser();
    User collaborator = persistUser();
    Room room = persistRoom("Discoverable", true, true);
    persistRoomPermission(room, owner, PermissionType.OWNER);
    persistRoomPermission(room, collaborator, PermissionType.EDITOR);

    roomService.updateRoom(owner, room.getId(), new RoomUpdateRequestDto("Unlisted", true, false));

    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(room.getId()),
            RoomMetadataUpdatedEvent.class,
            payload -> assertFalse(payload.room().getIsDiscoverable()));
    getMessageAsserter()
        .assertSend(
            Destinations.topicGeneral(),
            GeneralRoomNowUnavailableEvent.class,
            payload -> assertEquals(room.getId(), payload.roomId()));
    getMessageAsserter()
        .assertSendToUser(
            owner.getId(),
            GeneralRoomNowAvailableEvent.class,
            payload -> {
              assertEquals(room.getId(), payload.room().getId());
              assertEquals(PermissionType.OWNER, payload.room().getUserPermissionType());
            });
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            GeneralRoomNowAvailableEvent.class,
            payload -> {
              assertEquals(room.getId(), payload.room().getId());
              assertEquals(PermissionType.EDITOR, payload.room().getUserPermissionType());
            });
  }

  @Test
  void testDiscoverableRoomAddAndUpdatePermissionNotifiesUserQueue() {
    User owner = persistUser();
    User collaborator = persistUser();
    Room room = persistRoom("Discoverable", true, true);
    persistRoomPermission(room, owner, PermissionType.OWNER);

    roomService.addPermission(
        owner,
        room.getId(),
        new PermissionAddRequestDto(collaborator.getId(), PermissionType.READER));
    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(room.getId()),
            PermissionAddedEvent.class,
            payload -> assertEquals(collaborator.getId(), payload.user().getId()));
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            GeneralRoomNowAvailableEvent.class,
            payload -> {
              assertEquals(room.getId(), payload.room().getId());
              assertEquals(PermissionType.READER, payload.room().getUserPermissionType());
            });

    roomService.updatePermission(
        owner,
        room.getId(),
        new PermissionUpdateRequestDto(collaborator.getId(), PermissionType.EDITOR));
    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(room.getId()),
            PermissionUpdatedEvent.class,
            payload -> assertEquals(PermissionType.EDITOR, payload.permissionType()));
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            UserRoomPermissionUpdatedEvent.class,
            payload -> {
              assertEquals(room.getId(), payload.roomId());
              assertEquals(PermissionType.EDITOR, payload.userPermissionType());
            });
  }

  @Test
  void testDiscoverableRoomRemovePermissionClearsUserPermission() {
    User owner = persistUser();
    User collaborator = persistUser();
    Room room = persistRoom("Discoverable", true, true);
    persistRoomPermission(room, owner, PermissionType.OWNER);
    persistRoomPermission(room, collaborator, PermissionType.EDITOR);

    roomService.removePermission(
        owner, room.getId(), new PermissionRemoveRequestDto(collaborator.getId()));
    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(room.getId()),
            PermissionRemovedEvent.class,
            payload -> assertEquals(collaborator.getId(), payload.userId()));
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            UserRoomPermissionUpdatedEvent.class,
            payload -> {
              assertEquals(room.getId(), payload.roomId());
              assertNull(payload.userPermissionType());
            });
  }

  private User persistUser() {
    return userRepository.saveAndFlush(TestUsers.createUser(UUID.randomUUID()));
  }

  private Room persistRoom(String title, boolean isPublic, boolean isDiscoverable) {
    return roomRepository.saveAndFlush(
        Room.builder()
            .title(title)
            .isPublic(isPublic)
            .isDiscoverable(isDiscoverable)
            .roomUsers(List.of())
            .build());
  }

  private Piece persistPublicPiece() {
    return pieceRepository.saveAndFlush(
        Piece.builder()
            .title("Piece")
            .composer("Composer")
            .year("2026")
            .description("Desc")
            .difficulty("Easy")
            .bpmRange("60-80")
            .isPublic(true)
            .isDiscoverable(true)
            .build());
  }

  private void persistRoomPermission(Room room, User user, PermissionType permissionType) {
    permissionRepository.saveAndFlush(
        RoomPermission.builder().room(room).user(user).permissionType(permissionType).build());
  }
}
