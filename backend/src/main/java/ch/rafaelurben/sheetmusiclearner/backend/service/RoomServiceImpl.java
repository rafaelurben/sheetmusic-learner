/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static org.hibernate.Hibernate.initialize;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.*;
import ch.rafaelurben.sheetmusiclearner.backend.config.auditing.AuditRevisionListener;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ErrorCode;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.*;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.*;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.RoomMapper;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.UserMapper;
import ch.rafaelurben.sheetmusiclearner.backend.model.Piece;
import ch.rafaelurben.sheetmusiclearner.backend.model.Room;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PieceRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.RoomRepository;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@RequiredArgsConstructor
public class RoomServiceImpl implements RoomService {

  private final MessagingService messagingService;
  private final PermissionService permissionService;
  private final RoomRepository roomRepository;
  private final PieceRepository pieceRepository;
  private final RoomMapper roomMapper;
  private final UserMapper userMapper;

  private Piece getPieceById(final UUID pieceId) {
    return pieceRepository
        .findById(pieceId)
        .orElseThrow(() -> new ObjectNotFoundException("Piece not found"));
  }

  private Piece getReadablePieceById(final User user, final UUID pieceId) {
    Piece piece = getPieceById(pieceId);
    permissionService.ensureReadable(piece, user);
    return piece;
  }

  private Room getRoomById(final UUID roomId) {
    return roomRepository
        .findById(roomId)
        .orElseThrow(() -> new ObjectNotFoundException("Room not found"));
  }

  @Override
  @Transactional(readOnly = true)
  public List<RoomMetadataDto> getAllAvailableRooms(final User user) {
    Map<UUID, PermissionType> permissionsByRoomId =
        permissionService.getRoomPermissionsForUser(user);
    return roomRepository.findAccessibleByUserId(user.getId()).stream()
        .map(room -> roomMapper.toMetadataDto(room, permissionsByRoomId.get(room.getId())))
        .toList();
  }

  @Override
  @Transactional(readOnly = true)
  public void ensureReadableByUser(final User user, final UUID roomId) {
    Room room = getRoomById(roomId);
    permissionService.ensureReadable(room, user);
  }

  @Override
  @Transactional
  public RoomDto createRoom(final User user, final RoomCreateRequestDto createRequestDto) {
    permissionService.validateVisibility(
        createRequestDto.getIsPublic(), createRequestDto.getIsDiscoverable());

    Room room = roomMapper.toEntityFromCreateRequest(createRequestDto);
    permissionService.initializeOwnerPermission(room, user);
    room.setRoomUsers(new ArrayList<>()); // Ensures roomUsers is not null in DTO
    if (createRequestDto.getPieceId() != null) {
      Piece piece = getReadablePieceById(user, createRequestDto.getPieceId());
      room.setPiece(piece);
    }

    room = roomRepository.save(room);
    RoomMetadataDto roomMetadataDto = roomMapper.toMetadataDto(room);
    RoomMetadataDto creatorRoomMetadataDto = roomMapper.toMetadataDto(room, PermissionType.OWNER);

    permissionService.notifyCreated(
        room,
        user.getId(),
        new GeneralRoomNowAvailableEvent(roomMetadataDto).asDto(),
        new GeneralRoomNowAvailableEvent(creatorRoomMetadataDto).asDto());

    return roomMapper.toDto(room);
  }

  @Override
  @Transactional(readOnly = true)
  public RoomDto getRoomById(final User user, final UUID roomId) {
    Room room = getRoomById(roomId);
    permissionService.ensureReadable(room, user);
    return roomMapper.toDto(room);
  }

  @Override
  @Transactional
  public void deleteRoom(final User user, final UUID roomId) {
    Room room = getRoomById(roomId);
    initialize(room.getPermissions()); // Ensure collection is loaded
    permissionService.ensurePermission(room, user, EnumSet.of(PermissionType.OWNER));

    boolean wasDiscoverable = room.isDiscoverable();
    Collection<UUID> permittedUserIds = permissionService.getPermittedUserIds(room);

    AuditRevisionListener.setRevisionKind(RevisionKind.DELETE);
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
      roomRepository.delete(room);
      roomRepository.flush();
    } finally {
      if (!TransactionSynchronizationManager.isSynchronizationActive()) {
        AuditRevisionListener.clearRevisionKind();
      }
    }

    permissionService.notifyDeleted(
        wasDiscoverable,
        permittedUserIds,
        new GeneralRoomNowUnavailableEvent(roomId).asDto(),
        Destinations.topicRoom(roomId),
        new RoomDeletedEvent().asDto());
  }

  @Override
  @Transactional(readOnly = true)
  public void sendChatMessage(
      final User user, final UUID roomId, final RoomChatMessageRequestDto dto) {
    Room room = getRoomById(roomId);
    permissionService.ensureReadable(room, user);
    UserDto userDto = userMapper.toDto(user);

    messagingService.send(
        Destinations.topicRoom(roomId),
        new RoomChatMessageEvent(UUID.randomUUID(), userDto, dto.message(), Instant.now()).asDto());
  }

  @Override
  @Transactional
  public void changePiece(final User user, final UUID roomId, final RoomChangePieceRequestDto dto) {
    Room room = getRoomById(roomId);
    permissionService.ensurePermission(
        room, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    Piece piece = getReadablePieceById(user, dto.pieceId());
    room.setPiece(piece);
    room = roomRepository.save(room);

    RoomMetadataDto roomMetadataDto = roomMapper.toMetadataDto(room);
    permissionService.notifyMetadataChanged(
        room, new GeneralRoomMetadataUpdatedEvent(roomMetadataDto).asDto());
    messagingService.send(
        Destinations.topicRoom(roomId), new RoomPieceChangedEvent(piece.getId()).asDto());
  }

  @Override
  @Transactional
  public void updateRoom(
      final User user, final UUID roomId, final RoomUpdateRequestDto updateRequestDto) {
    permissionService.validateVisibility(
        updateRequestDto.isPublic(), updateRequestDto.isDiscoverable());

    Room room = getRoomById(roomId);
    boolean wasDiscoverable = room.isDiscoverable();
    permissionService.ensureUpdatePermission(
        room, user, updateRequestDto.isPublic(), updateRequestDto.isDiscoverable());

    roomMapper.updateEntityFromUpdateRequest(room, updateRequestDto);
    final Room savedRoom = roomRepository.save(room);

    RoomMetadataDto roomMetadataDto = roomMapper.toMetadataDto(savedRoom);
    messagingService.send(
        Destinations.topicRoom(roomId), new RoomMetadataUpdatedEvent(roomMetadataDto).asDto());

    permissionService.notifyMetadataUpdated(
        savedRoom,
        wasDiscoverable,
        new GeneralRoomNowAvailableEvent(roomMetadataDto).asDto(),
        permissionType ->
            new GeneralRoomNowAvailableEvent(roomMapper.toMetadataDto(savedRoom, permissionType))
                .asDto(),
        new GeneralRoomMetadataUpdatedEvent(roomMetadataDto).asDto(),
        new GeneralRoomNowUnavailableEvent(roomId).asDto());
  }

  @Override
  @Transactional
  public void addPermission(
      final User user, final UUID roomId, final PermissionAddRequestDto addRequestDto) {
    Room room = getRoomById(roomId);
    permissionService.addPermission(
        user,
        room,
        addRequestDto,
        Destinations.topicRoom(roomId),
        () -> roomRepository.save(room),
        permissionType ->
            new GeneralRoomNowAvailableEvent(roomMapper.toMetadataDto(room, permissionType))
                .asDto());
  }

  @Override
  @Transactional
  public void updatePermission(
      final User user, final UUID roomId, final PermissionUpdateRequestDto updateRequestDto) {
    Room room = getRoomById(roomId);
    permissionService.updatePermission(
        user,
        room,
        updateRequestDto,
        Destinations.topicRoom(roomId),
        () -> roomRepository.save(room),
        permissionType -> new UserRoomPermissionUpdatedEvent(room.getId(), permissionType).asDto());
  }

  @Override
  @Transactional
  public void removePermission(
      final User user, final UUID roomId, final PermissionRemoveRequestDto removeRequestDto) {
    Room room = getRoomById(roomId);
    permissionService.removePermission(
        user,
        room,
        removeRequestDto,
        Destinations.topicRoom(roomId),
        () -> roomRepository.save(room),
        () -> new GeneralRoomNowUnavailableEvent(room.getId()).asDto(),
        () -> new UserRoomPermissionUpdatedEvent(room.getId(), null).asDto());
  }

  @Override
  @Transactional
  public void controlPlay(final User user, final UUID roomId) {
    Room room = getRoomById(roomId);
    permissionService.ensurePermission(
        room, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    room.setPlaying(true);
    room.setLastPlayTimestamp(Instant.now().plusSeconds(1)); // Prevent cut-off
    room = roomRepository.save(room);

    messagingService.send(
        Destinations.topicRoom(roomId), RoomPlaybackStateChangedEvent.fromRoom(room).asDto());
  }

  @Override
  @Transactional
  public void controlPause(
      final User user, final UUID roomId, final RoomControlPauseRequestDto dto) {
    Room room = getRoomById(roomId);
    permissionService.ensurePermission(
        room, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    room.setPlaying(false);
    if (dto != null && dto.bar() != null) {
      room.setLastPlayBar(dto.bar());
    }
    room = roomRepository.save(room);

    messagingService.send(
        Destinations.topicRoom(roomId), RoomPlaybackStateChangedEvent.fromRoom(room).asDto());
  }

  @Override
  @Transactional
  public void controlPosition(
      final User user, final UUID roomId, final RoomControlPositionRequestDto dto) {
    Room room = getRoomById(roomId);
    permissionService.ensurePermission(
        room, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    room.setLastPlayBar(dto.bar());
    room.setLastPlayTimestamp(Instant.now().plusSeconds(1)); // Prevent cut-off
    room = roomRepository.save(room);

    messagingService.send(
        Destinations.topicRoom(roomId), RoomPlaybackStateChangedEvent.fromRoom(room).asDto());
  }

  @Override
  @Transactional
  public void controlPlaybackConfig(
      final User user, final UUID roomId, final RoomControlPlaybackConfigRequestDto dto) {
    Room room = getRoomById(roomId);
    permissionService.ensurePermission(
        room, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    if (room.isPlaying()) {
      throw new BadRequestException(
          ErrorCode.PLAYBACK_CONFIG_REQUIRES_PAUSED,
          "Playback configuration can only be changed while playback is paused");
    }

    if (dto.tempoMultiplier() != null) {
      room.setTempoMultiplier(dto.tempoMultiplier());
    }
    if (dto.countIn() != null) {
      room.setCountIn(dto.countIn());
    }
    room = roomRepository.save(room);

    messagingService.send(
        Destinations.topicRoom(roomId), RoomPlaybackStateChangedEvent.fromRoom(room).asDto());
  }
}
