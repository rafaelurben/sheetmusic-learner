/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static org.junit.jupiter.api.Assertions.*;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.InsufficientPermissionException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.*;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PermissionAddRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PermissionRemoveRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PermissionUpdateRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.PieceMapper;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.RoomMapper;
import ch.rafaelurben.sheetmusiclearner.backend.model.*;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PermissionRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PieceRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.RoomRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.UserRepository;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.BaseSpringBootTest;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.TestUsers;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

class PermissionServiceTest extends BaseSpringBootTest {

  @Autowired private PermissionService permissionService;
  @Autowired private PieceRepository pieceRepository;
  @Autowired private RoomRepository roomRepository;
  @Autowired private PermissionRepository permissionRepository;
  @Autowired private UserRepository userRepository;
  @Autowired private PieceMapper pieceMapper;
  @Autowired private RoomMapper roomMapper;
  @Autowired private PlatformTransactionManager transactionManager;

  @Test
  void testValidateVisibility() {
    assertDoesNotThrow(() -> permissionService.validateVisibility(false, false));
    assertDoesNotThrow(() -> permissionService.validateVisibility(true, false));
    assertDoesNotThrow(() -> permissionService.validateVisibility(true, true));

    assertThrows(
        BadRequestException.class, () -> permissionService.validateVisibility(false, true));
    assertThrows(
        BadRequestException.class, () -> permissionService.validateVisibility(null, false));
    assertThrows(BadRequestException.class, () -> permissionService.validateVisibility(true, null));
  }

  @Test
  void testPiecePermissionLifecycleNonDiscoverable() {
    User owner = persistUser();
    User collaborator = persistUser();
    Piece piece = persistPiece(false, false);
    persistPiecePermission(piece, owner, PermissionType.OWNER);
    UUID pieceId = piece.getId();

    new TransactionTemplate(transactionManager)
        .executeWithoutResult(
            ignored -> {
              Piece loaded = pieceRepository.findById(pieceId).orElseThrow();
              permissionService.addPermission(
                  owner,
                  loaded,
                  new PermissionAddRequestDto(collaborator.getId(), PermissionType.EDITOR),
                  Destinations.topicPiece(pieceId),
                  () -> pieceRepository.save(loaded),
                  () ->
                      new GeneralPieceNowAvailableEvent(pieceMapper.toMetadataDto(loaded)).asDto());
            });

    assertEquals(
        PermissionType.EDITOR,
        permissionRepository
            .findByPieceIdAndUserId(pieceId, collaborator.getId())
            .orElseThrow()
            .getPermissionType());
    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(pieceId),
            PermissionAddedEvent.class,
            payload -> {
              assertEquals(collaborator.getId(), payload.user().getId());
              assertEquals(PermissionType.EDITOR, payload.permissionType());
            });
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            GeneralPieceNowAvailableEvent.class,
            payload -> assertEquals(pieceId, payload.piece().getId()));

    // Duplicate add rejected
    assertThrows(
        BadRequestException.class,
        () ->
            new TransactionTemplate(transactionManager)
                .executeWithoutResult(
                    ignored -> {
                      Piece loaded = pieceRepository.findById(pieceId).orElseThrow();
                      permissionService.addPermission(
                          owner,
                          loaded,
                          new PermissionAddRequestDto(collaborator.getId(), PermissionType.READER),
                          Destinations.topicPiece(pieceId),
                          () -> pieceRepository.save(loaded),
                          () ->
                              new GeneralPieceNowAvailableEvent(pieceMapper.toMetadataDto(loaded))
                                  .asDto());
                    }));

    // Update permission
    new TransactionTemplate(transactionManager)
        .executeWithoutResult(
            ignored -> {
              Piece loaded = pieceRepository.findById(pieceId).orElseThrow();
              permissionService.updatePermission(
                  owner,
                  loaded,
                  new PermissionUpdateRequestDto(collaborator.getId(), PermissionType.READER),
                  Destinations.topicPiece(pieceId),
                  () -> pieceRepository.save(loaded));
            });

    assertEquals(
        PermissionType.READER,
        permissionRepository
            .findByPieceIdAndUserId(pieceId, collaborator.getId())
            .orElseThrow()
            .getPermissionType());
    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(pieceId),
            PermissionUpdatedEvent.class,
            payload -> {
              assertEquals(collaborator.getId(), payload.userId());
              assertEquals(PermissionType.READER, payload.permissionType());
            });

    // Remove permission
    new TransactionTemplate(transactionManager)
        .executeWithoutResult(
            ignored -> {
              Piece loaded = pieceRepository.findById(pieceId).orElseThrow();
              permissionService.removePermission(
                  owner,
                  loaded,
                  new PermissionRemoveRequestDto(collaborator.getId()),
                  Destinations.topicPiece(pieceId),
                  () -> pieceRepository.save(loaded),
                  () -> new GeneralPieceNowUnavailableEvent(pieceId).asDto());
            });

    assertTrue(
        permissionRepository.findByPieceIdAndUserId(pieceId, collaborator.getId()).isEmpty());
    getMessageAsserter()
        .assertSend(
            Destinations.topicPiece(pieceId),
            PermissionRemovedEvent.class,
            payload -> assertEquals(collaborator.getId(), payload.userId()));
    getMessageAsserter()
        .assertSendToUser(
            collaborator.getId(),
            GeneralPieceNowUnavailableEvent.class,
            payload -> assertEquals(pieceId, payload.pieceId()));
  }

  @Test
  void testRoomPermissionGuardsAndDiscoverableDoesNotSendUserEvents() {
    User owner = persistUser();
    User secondOwner = persistUser();
    User editor = persistUser();
    Room room = persistRoom(true, true);
    persistRoomPermission(room, owner, PermissionType.OWNER);
    persistRoomPermission(room, editor, PermissionType.EDITOR);
    UUID roomId = room.getId();

    // Editor cannot add permissions
    assertThrows(
        InsufficientPermissionException.class,
        () ->
            new TransactionTemplate(transactionManager)
                .executeWithoutResult(
                    ignored -> {
                      Room loaded = roomRepository.findById(roomId).orElseThrow();
                      permissionService.addPermission(
                          editor,
                          loaded,
                          new PermissionAddRequestDto(secondOwner.getId(), PermissionType.READER),
                          Destinations.topicRoom(roomId),
                          () -> roomRepository.save(loaded),
                          () ->
                              new GeneralRoomNowAvailableEvent(roomMapper.toMetadataDto(loaded))
                                  .asDto());
                    }));

    // Owner cannot modify own permission
    assertThrows(
        BadRequestException.class,
        () ->
            new TransactionTemplate(transactionManager)
                .executeWithoutResult(
                    ignored -> {
                      Room loaded = roomRepository.findById(roomId).orElseThrow();
                      permissionService.updatePermission(
                          owner,
                          loaded,
                          new PermissionUpdateRequestDto(owner.getId(), PermissionType.EDITOR),
                          Destinations.topicRoom(roomId),
                          () -> roomRepository.save(loaded));
                    }));

    // Adding second owner on discoverable room sends only room topic event (no user queue event)
    new TransactionTemplate(transactionManager)
        .executeWithoutResult(
            ignored -> {
              Room loaded = roomRepository.findById(roomId).orElseThrow();
              permissionService.addPermission(
                  owner,
                  loaded,
                  new PermissionAddRequestDto(secondOwner.getId(), PermissionType.OWNER),
                  Destinations.topicRoom(roomId),
                  () -> roomRepository.save(loaded),
                  () -> new GeneralRoomNowAvailableEvent(roomMapper.toMetadataDto(loaded)).asDto());
            });

    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(roomId),
            PermissionAddedEvent.class,
            payload -> {
              assertEquals(secondOwner.getId(), payload.user().getId());
              assertEquals(PermissionType.OWNER, payload.permissionType());
            });

    // Second owner can demote first owner while remaining owner
    new TransactionTemplate(transactionManager)
        .executeWithoutResult(
            ignored -> {
              Room loaded = roomRepository.findById(roomId).orElseThrow();
              permissionService.updatePermission(
                  secondOwner,
                  loaded,
                  new PermissionUpdateRequestDto(owner.getId(), PermissionType.EDITOR),
                  Destinations.topicRoom(roomId),
                  () -> roomRepository.save(loaded));
            });

    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(roomId),
            PermissionUpdatedEvent.class,
            payload -> {
              assertEquals(owner.getId(), payload.userId());
              assertEquals(PermissionType.EDITOR, payload.permissionType());
            });

    // Removing editor on discoverable room sends only room topic event
    new TransactionTemplate(transactionManager)
        .executeWithoutResult(
            ignored -> {
              Room loaded = roomRepository.findById(roomId).orElseThrow();
              permissionService.removePermission(
                  secondOwner,
                  loaded,
                  new PermissionRemoveRequestDto(editor.getId()),
                  Destinations.topicRoom(roomId),
                  () -> roomRepository.save(loaded),
                  () -> new GeneralRoomNowUnavailableEvent(roomId).asDto());
            });

    getMessageAsserter()
        .assertSend(
            Destinations.topicRoom(roomId),
            PermissionRemovedEvent.class,
            payload -> assertEquals(editor.getId(), payload.userId()));
  }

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

  private Room persistRoom(boolean isPublic, boolean isDiscoverable) {
    return roomRepository.saveAndFlush(
        Room.builder()
            .title("Room")
            .isPublic(isPublic)
            .isDiscoverable(isDiscoverable)
            .roomUsers(List.of())
            .build());
  }

  private void persistPiecePermission(Piece piece, User user, PermissionType permissionType) {
    permissionRepository.saveAndFlush(
        PiecePermission.builder().piece(piece).user(user).permissionType(permissionType).build());
  }

  private void persistRoomPermission(Room room, User user, PermissionType permissionType) {
    permissionRepository.saveAndFlush(
        RoomPermission.builder().room(room).user(user).permissionType(permissionType).build());
  }
}
