/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceMetadataDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RestorablePieceDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RestorableRoomDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RevisionKind;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RoomMetadataDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.UserDto;
import ch.rafaelurben.sheetmusiclearner.backend.config.auditing.AuditRevisionListener;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralPieceNowAvailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralRoomNowAvailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.PieceMapper;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.RoomMapper;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.ScoreSheetMapper;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.SectionMapper;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.UserMapper;
import ch.rafaelurben.sheetmusiclearner.backend.model.Piece;
import ch.rafaelurben.sheetmusiclearner.backend.model.PiecePermission;
import ch.rafaelurben.sheetmusiclearner.backend.model.PieceStructure;
import ch.rafaelurben.sheetmusiclearner.backend.model.Room;
import ch.rafaelurben.sheetmusiclearner.backend.model.RoomPermission;
import ch.rafaelurben.sheetmusiclearner.backend.model.ScoreSheet;
import ch.rafaelurben.sheetmusiclearner.backend.model.Section;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.model.auditing.AuditRevisionEntry;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.PieceStructureDocument;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PieceRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.RoomRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.UserRepository;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.hibernate.envers.AuditReader;
import org.hibernate.envers.AuditReaderFactory;
import org.hibernate.envers.RevisionType;
import org.hibernate.envers.query.AuditEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@RequiredArgsConstructor
@Slf4j
@PreAuthorize("hasRole('ADMIN')")
public class AdminServiceImpl implements AdminService {

  private final UserRepository userRepository;
  private final PieceRepository pieceRepository;
  private final RoomRepository roomRepository;
  private final UserMapper userMapper;
  private final PieceMapper pieceMapper;
  private final RoomMapper roomMapper;
  private final ScoreSheetMapper scoreSheetMapper;
  private final SectionMapper sectionMapper;
  private final MessagingService messagingService;
  private final EntityManager entityManager;

  private record DeletedEntityInfo<T>(
      UUID id, T snapshot, AuditRevisionEntry deleteRevision, Number previousRevision) {}

  private void registerRestoreRevisionKind() {
    AuditRevisionListener.setRevisionKind(RevisionKind.RESTORE);
    if (TransactionSynchronizationManager.isSynchronizationActive()) {
      TransactionSynchronizationManager.registerSynchronization(
          new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
              AuditRevisionListener.clearRevisionKind();
            }
          });
    }
  }

  private void clearRevisionKindIfNoSync() {
    if (!TransactionSynchronizationManager.isSynchronizationActive()) {
      AuditRevisionListener.clearRevisionKind();
    }
  }

  private Optional<Number> findPreviousRevision(
      AuditReader auditReader, Class<?> entityClass, UUID entityId, int deleteRevisionId) {
    List<Number> revisions = auditReader.getRevisions(entityClass, entityId);
    Number previous = null;
    for (Number rev : revisions) {
      if (rev.intValue() < deleteRevisionId) {
        previous = rev;
      }
    }
    return Optional.ofNullable(previous);
  }

  private <T> Optional<DeletedEntityInfo<T>> findDeletedEntity(
      AuditReader auditReader, Class<T> entityClass, UUID entityId) {
    @SuppressWarnings("unchecked")
    List<Object[]> results =
        auditReader
            .createQuery()
            .forRevisionsOfEntity(entityClass, false, true)
            .add(AuditEntity.id().eq(entityId))
            .add(AuditEntity.revisionNumber().maximize().computeAggregationInInstanceContext())
            .add(AuditEntity.revisionType().eq(RevisionType.DEL))
            .getResultList();

    if (results.isEmpty()) {
      return Optional.empty();
    }

    AuditRevisionEntry deleteRevision = (AuditRevisionEntry) results.getFirst()[1];
    Optional<Number> prevRevOpt =
        findPreviousRevision(auditReader, entityClass, entityId, deleteRevision.getId());
    if (prevRevOpt.isEmpty()) {
      return Optional.empty();
    }

    Number prevRev = prevRevOpt.get();
    T snapshot = auditReader.find(entityClass, entityId, prevRev);
    if (snapshot == null) {
      return Optional.empty();
    }

    return Optional.of(new DeletedEntityInfo<>(entityId, snapshot, deleteRevision, prevRev));
  }

  @Override
  @Transactional(readOnly = true)
  public List<UserDto> getAllUsers() {
    return userRepository.findAll().stream().map(userMapper::toDto).toList();
  }

  @Override
  @Transactional(readOnly = true)
  public List<PieceMetadataDto> getAllPieces() {
    return pieceRepository.findAll().stream().map(pieceMapper::toMetadataDto).toList();
  }

  @Override
  @Transactional(readOnly = true)
  public List<RoomMetadataDto> getAllRooms() {
    return roomRepository.findAll().stream().map(roomMapper::toMetadataDto).toList();
  }

  @Override
  @Transactional(readOnly = true)
  public List<RestorablePieceDto> getRestorablePieces() {
    AuditReader auditReader = AuditReaderFactory.get(entityManager);

    @SuppressWarnings("unchecked")
    List<Object[]> deletedRows =
        auditReader
            .createQuery()
            .forRevisionsOfEntity(Piece.class, false, true)
            .add(AuditEntity.revisionNumber().maximize().computeAggregationInInstanceContext())
            .add(AuditEntity.revisionType().eq(RevisionType.DEL))
            .getResultList();

    Map<UUID, UserDto> userCache = new HashMap<>();
    List<RestorablePieceDto> result = new ArrayList<>();

    for (Object[] row : deletedRows) {
      Piece deletedStub = (Piece) row[0];
      AuditRevisionEntry deleteRev = (AuditRevisionEntry) row[1];
      UUID pieceId = deletedStub.getId();

      if (pieceRepository.existsById(pieceId)) {
        continue;
      }

      Optional<Number> prevRevOpt =
          findPreviousRevision(auditReader, Piece.class, pieceId, deleteRev.getId());
      if (prevRevOpt.isEmpty()) {
        continue;
      }

      Piece snapshot = auditReader.find(Piece.class, pieceId, prevRevOpt.get());
      if (snapshot == null) {
        continue;
      }

      UserDto deletedBy =
          userCache.computeIfAbsent(
              deleteRev.getUserId(),
              id -> userRepository.findById(id).map(userMapper::toDto).orElse(null));

      result.add(
          RestorablePieceDto.builder()
              .id(pieceId)
              .title(snapshot.getTitle())
              .composer(snapshot.getComposer())
              .year(snapshot.getYear())
              .difficulty(snapshot.getDifficulty())
              .isPublic(snapshot.isPublic())
              .isDiscoverable(snapshot.isDiscoverable())
              .deletedAt(Instant.ofEpochMilli(deleteRev.getTimestamp()).toString())
              .deletedBy(deletedBy)
              .revisionId(prevRevOpt.get().intValue())
              .build());
    }

    result.sort(Comparator.comparing(RestorablePieceDto::getDeletedAt).reversed());
    return result;
  }

  @Override
  @Transactional
  public PieceMetadataDto restorePiece(User adminUser, UUID pieceId) {
    if (pieceRepository.existsById(pieceId)) {
      throw new BadRequestException("Piece already exists and cannot be restored");
    }

    AuditReader auditReader = AuditReaderFactory.get(entityManager);
    DeletedEntityInfo<Piece> deletedInfo =
        findDeletedEntity(auditReader, Piece.class, pieceId)
            .orElseThrow(() -> new ObjectNotFoundException("Deleted piece not found"));

    Piece historicalPiece = deletedInfo.snapshot();

    @SuppressWarnings("unchecked")
    List<PiecePermission> historicalPermissions =
        auditReader
            .createQuery()
            .forEntitiesAtRevision(PiecePermission.class, deletedInfo.previousRevision())
            .add(AuditEntity.relatedId(PiecePermission.Fields.piece).eq(pieceId))
            .getResultList();

    registerRestoreRevisionKind();
    Piece restoredPiece;
    try {
      restoredPiece =
          Piece.builder()
              .id(pieceId)
              .title(historicalPiece.getTitle())
              .composer(historicalPiece.getComposer())
              .year(historicalPiece.getYear())
              .description(historicalPiece.getDescription())
              .difficulty(historicalPiece.getDifficulty())
              .bpmRange(historicalPiece.getBpmRange())
              .isPublic(historicalPiece.isPublic())
              .isDiscoverable(historicalPiece.isDiscoverable())
              .scoreSheets(new ArrayList<>())
              .sections(new ArrayList<>())
              .permissions(new ArrayList<>())
              .build();

      // Restore score sheets
      Map<UUID, ScoreSheet> restoredScoreSheetsByOldId = new HashMap<>();
      if (historicalPiece.getScoreSheets() != null) {
        for (ScoreSheet historicalSheet : historicalPiece.getScoreSheets()) {
          ScoreSheet newSheet = new ScoreSheet();
          scoreSheetMapper.updateFromHistoricalVersion(newSheet, historicalSheet);
          newSheet.setPiece(restoredPiece);
          restoredPiece.getScoreSheets().add(newSheet);
          restoredScoreSheetsByOldId.put(historicalSheet.getId(), newSheet);
        }
      }

      // Restore sections
      if (historicalPiece.getSections() != null) {
        for (Section historicalSection : historicalPiece.getSections()) {
          Section newSection = new Section();
          sectionMapper.updateFromHistoricalVersion(newSection, historicalSection);
          newSection.setPiece(restoredPiece);
          if (historicalSection.getScoreSheet() != null) {
            newSection.setScoreSheet(
                restoredScoreSheetsByOldId.get(historicalSection.getScoreSheet().getId()));
          }
          restoredPiece.getSections().add(newSection);
        }
      }

      // Restore PieceStructure JSONB snapshot from right before deletion
      int preDeleteRev = deletedInfo.deleteRevision().getId() - 1;
      PieceStructure historicalStructure =
          preDeleteRev > 0
              ? auditReader.find(PieceStructure.class, pieceId, preDeleteRev)
              : historicalPiece.getStructure();
      PieceStructureDocument restoredDoc =
          historicalStructure != null && historicalStructure.getStructure() != null
              ? historicalStructure.getStructure().copy()
              : PieceStructureDocument.empty();
      PieceStructure restoredStructure = PieceStructure.emptyFor(restoredPiece);
      restoredStructure.setStructure(restoredDoc);
      restoredPiece.setStructure(restoredStructure);

      // Restore permissions from pre-deletion revision
      boolean hasOwner = false;
      for (PiecePermission historicalPerm : historicalPermissions) {
        UUID permUserId = historicalPerm.getUser().getId();
        Optional<User> permUserOpt = userRepository.findById(permUserId);
        if (permUserOpt.isPresent()) {
          PermissionType type = historicalPerm.getPermissionType();
          if (type == PermissionType.OWNER) {
            hasOwner = true;
          }
          restoredPiece
              .getPermissions()
              .add(restoredPiece.createPermission(permUserOpt.get(), type));
        }
      }

      if (!hasOwner) {
        User managedAdmin = userRepository.getReferenceById(adminUser.getId());
        restoredPiece
            .getPermissions()
            .add(restoredPiece.createPermission(managedAdmin, PermissionType.OWNER));
      }

      entityManager.persist(restoredPiece);
      entityManager.flush();

      if (!restoredScoreSheetsByOldId.isEmpty()) {
        Map<UUID, UUID> scoreSheetIdMap = new HashMap<>();
        for (Map.Entry<UUID, ScoreSheet> entry : restoredScoreSheetsByOldId.entrySet()) {
          scoreSheetIdMap.put(entry.getKey(), entry.getValue().getId());
        }
        PieceStructureDocument remappedDoc = restoredPiece.getStructure().getStructure().copy();
        remappedDoc.remapScoreSheetIds(scoreSheetIdMap);
        restoredPiece.getStructure().setStructure(remappedDoc);
        entityManager.flush();
      }
    } finally {
      clearRevisionKindIfNoSync();
    }

    log.info("Admin {} restored piece {}", adminUser.getId(), pieceId);

    PieceMetadataDto metadataDto = pieceMapper.toMetadataDto(restoredPiece);
    if (restoredPiece.isDiscoverable()) {
      messagingService.send(
          Destinations.topicGeneral(), new GeneralPieceNowAvailableEvent(metadataDto).asDto());
    }
    for (PiecePermission permission : restoredPiece.getPermissions()) {
      messagingService.sendToUser(
          permission.getUser().getId(),
          new GeneralPieceNowAvailableEvent(
                  pieceMapper.toMetadataDto(restoredPiece, permission.getPermissionType()))
              .asDto());
    }

    return metadataDto;
  }

  @Override
  @Transactional(readOnly = true)
  public List<RestorableRoomDto> getRestorableRooms() {
    AuditReader auditReader = AuditReaderFactory.get(entityManager);

    @SuppressWarnings("unchecked")
    List<Object[]> deletedRows =
        auditReader
            .createQuery()
            .forRevisionsOfEntity(Room.class, false, true)
            .add(AuditEntity.revisionNumber().maximize().computeAggregationInInstanceContext())
            .add(AuditEntity.revisionType().eq(RevisionType.DEL))
            .getResultList();

    Map<UUID, UserDto> userCache = new HashMap<>();
    List<RestorableRoomDto> result = new ArrayList<>();

    for (Object[] row : deletedRows) {
      Room deletedStub = (Room) row[0];
      AuditRevisionEntry deleteRev = (AuditRevisionEntry) row[1];
      UUID roomId = deletedStub.getId();

      if (roomRepository.existsById(roomId)) {
        continue;
      }

      Optional<Number> prevRevOpt =
          findPreviousRevision(auditReader, Room.class, roomId, deleteRev.getId());
      if (prevRevOpt.isEmpty()) {
        continue;
      }

      Room snapshot = auditReader.find(Room.class, roomId, prevRevOpt.get());
      if (snapshot == null) {
        continue;
      }

      UUID pieceId = snapshot.getPiece() != null ? snapshot.getPiece().getId() : null;
      UserDto deletedBy =
          userCache.computeIfAbsent(
              deleteRev.getUserId(),
              id -> userRepository.findById(id).map(userMapper::toDto).orElse(null));

      result.add(
          RestorableRoomDto.builder()
              .id(roomId)
              .title(snapshot.getTitle())
              .pieceId(pieceId)
              .isPublic(snapshot.isPublic())
              .isDiscoverable(snapshot.isDiscoverable())
              .deletedAt(Instant.ofEpochMilli(deleteRev.getTimestamp()).toString())
              .deletedBy(deletedBy)
              .revisionId(prevRevOpt.get().intValue())
              .build());
    }

    result.sort(Comparator.comparing(RestorableRoomDto::getDeletedAt).reversed());
    return result;
  }

  @Override
  @Transactional
  public RoomMetadataDto restoreRoom(User adminUser, UUID roomId) {
    if (roomRepository.existsById(roomId)) {
      throw new BadRequestException("Room already exists and cannot be restored");
    }

    AuditReader auditReader = AuditReaderFactory.get(entityManager);
    DeletedEntityInfo<Room> deletedInfo =
        findDeletedEntity(auditReader, Room.class, roomId)
            .orElseThrow(() -> new ObjectNotFoundException("Deleted room not found"));

    Room historicalRoom = deletedInfo.snapshot();

    @SuppressWarnings("unchecked")
    List<RoomPermission> historicalPermissions =
        auditReader
            .createQuery()
            .forEntitiesAtRevision(RoomPermission.class, deletedInfo.previousRevision())
            .add(AuditEntity.relatedId(RoomPermission.Fields.room).eq(roomId))
            .getResultList();

    Piece attachedPiece = null;
    if (historicalRoom.getPiece() != null) {
      UUID historicalPieceId = historicalRoom.getPiece().getId();
      attachedPiece = pieceRepository.findById(historicalPieceId).orElse(null);
    }

    registerRestoreRevisionKind();
    Room restoredRoom;
    try {
      restoredRoom =
          Room.builder()
              .id(roomId)
              .title(historicalRoom.getTitle())
              .isPublic(historicalRoom.isPublic())
              .isDiscoverable(historicalRoom.isDiscoverable())
              .tempoMultiplier(
                  historicalRoom.getTempoMultiplier() != null
                      ? historicalRoom.getTempoMultiplier()
                      : 1.0f)
              .countIn(historicalRoom.isCountIn())
              .playing(false)
              .lastPlaySectionPosition(historicalRoom.getLastPlaySectionPosition())
              .lastPlayTimestamp(null)
              .piece(attachedPiece)
              .permissions(new ArrayList<>())
              .roomUsers(new ArrayList<>())
              .build();

      boolean hasOwner = false;
      for (RoomPermission historicalPerm : historicalPermissions) {
        UUID permUserId = historicalPerm.getUser().getId();
        Optional<User> permUserOpt = userRepository.findById(permUserId);
        if (permUserOpt.isPresent()) {
          PermissionType type = historicalPerm.getPermissionType();
          if (type == PermissionType.OWNER) {
            hasOwner = true;
          }
          restoredRoom.getPermissions().add(restoredRoom.createPermission(permUserOpt.get(), type));
        }
      }

      if (!hasOwner) {
        User managedAdmin = userRepository.getReferenceById(adminUser.getId());
        restoredRoom
            .getPermissions()
            .add(restoredRoom.createPermission(managedAdmin, PermissionType.OWNER));
      }

      entityManager.persist(restoredRoom);
      entityManager.flush();
    } finally {
      clearRevisionKindIfNoSync();
    }

    log.info("Admin {} restored room {}", adminUser.getId(), roomId);

    RoomMetadataDto metadataDto = roomMapper.toMetadataDto(restoredRoom);
    if (restoredRoom.isDiscoverable()) {
      messagingService.send(
          Destinations.topicGeneral(), new GeneralRoomNowAvailableEvent(metadataDto).asDto());
    }
    for (RoomPermission permission : restoredRoom.getPermissions()) {
      messagingService.sendToUser(
          permission.getUser().getId(),
          new GeneralRoomNowAvailableEvent(
                  roomMapper.toMetadataDto(restoredRoom, permission.getPermissionType()))
              .asDto());
    }

    return metadataDto;
  }
}
