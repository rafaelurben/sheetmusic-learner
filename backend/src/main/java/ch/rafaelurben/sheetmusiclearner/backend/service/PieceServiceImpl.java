/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static org.hibernate.Hibernate.initialize;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.*;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.InsufficientPermissionException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.*;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.*;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.PieceMapper;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.PieceStructureMapper;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.ScoreSheetMapper;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.SectionMapper;
import ch.rafaelurben.sheetmusiclearner.backend.model.Piece;
import ch.rafaelurben.sheetmusiclearner.backend.model.PieceStructure;
import ch.rafaelurben.sheetmusiclearner.backend.model.ScoreSheet;
import ch.rafaelurben.sheetmusiclearner.backend.model.Section;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PieceRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.RoomUserRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.ScoreSheetRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.SectionRepository;
import ch.rafaelurben.sheetmusiclearner.backend.utils.CollectionUtils;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import java.util.*;
import java.util.stream.IntStream;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Lazy;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
@Slf4j
public class PieceServiceImpl implements PieceService {

  private final PieceRepository pieceRepository;
  private final ScoreSheetRepository scoreSheetRepository;
  private final SectionRepository sectionRepository;
  private final RoomUserRepository roomUserRepository;
  private final PermissionService permissionService;
  private final PieceMapper pieceMapper;
  private final PieceStructureMapper pieceStructureMapper;
  private final ScoreSheetMapper scoreSheetMapper;
  private final SectionMapper sectionMapper;
  private final S3Service s3Service;
  private final MessagingService messagingService;

  @Lazy private final PieceServiceImpl thisProxy;

  private static final String PNG_MEDIA_TYPE = "image/png";

  private Piece getPieceEntityById(final UUID pieceId) {
    return pieceRepository
        .findById(pieceId)
        .orElseThrow(() -> new ObjectNotFoundException("Piece not found"));
  }

  private void ensureReadableByUser(final User user, final Piece piece) {
    if (permissionService.isDirectlyReadable(piece, user)) {
      return;
    }

    if (!roomUserRepository.existsByUserIdAndRoomPieceId(user.getId(), piece.getId())) {
      throw new InsufficientPermissionException("You do not have permission to view this piece");
    }
  }

  private int getNextScoreSheetPosition(final UUID pieceId) {
    return scoreSheetRepository.findMaxPositionByPieceId(pieceId).orElse(-1) + 1;
  }

  private ScoreSheet getScoreSheetEntityById(final Piece piece, final UUID scoreSheetId) {
    return CollectionUtils.findByIdOrThrow(
        piece.getScoreSheets(), scoreSheetId, "Score sheet not found");
  }

  private Section getSectionEntityById(final Piece piece, final UUID sectionId) {
    return CollectionUtils.findByIdOrThrow(piece.getSections(), sectionId, "Section not found");
  }

  private String createScoreSheetTitle(final MultipartFile file, final int position) {
    String originalFilename = file.getOriginalFilename();
    if (originalFilename == null || originalFilename.isBlank()) {
      return "Score Sheet " + (position + 1);
    }
    return originalFilename + " (" + position + ")";
  }

  private void validateSectionName(final String sectionName) {
    if (sectionName == null || sectionName.isBlank()) {
      throw new BadRequestException("Section name must not be blank");
    }
  }

  private void validateScoreSheetTitle(final String sheetName) {
    if (sheetName == null || sheetName.isBlank()) {
      throw new BadRequestException("Scoresheet title must not be blank");
    }
  }

  private void validatePngFile(final MultipartFile file) {
    String contentType = file.getContentType();
    if (contentType == null || !contentType.equals(PNG_MEDIA_TYPE)) {
      throw new BadRequestException(
          String.format(
              "File '%s' is not a PNG image. Only PNG files are accepted.",
              file.getOriginalFilename()));
    }
  }

  @Override
  @Transactional(readOnly = true)
  public List<PieceMetadataDto> getAllAccessiblePieces(final User user) {
    Map<UUID, PermissionType> permissionsByPieceId =
        permissionService.getPiecePermissionsForUser(user);
    return pieceRepository.findAccessibleByUserId(user.getId()).stream()
        .map(piece -> pieceMapper.toMetadataDto(piece, permissionsByPieceId.get(piece.getId())))
        .toList();
  }

  @Override
  @Transactional(readOnly = true)
  public void ensureReadableByUser(User user, UUID pieceId) {
    Piece piece = getPieceEntityById(pieceId);
    ensureReadableByUser(user, piece);
  }

  @Override
  @Transactional(readOnly = true)
  public void ensureUserPermission(
      User user, UUID pieceId, Set<PermissionType> acceptablePermissions) {
    Piece piece = getPieceEntityById(pieceId);
    permissionService.ensurePermission(piece, user, acceptablePermissions);
  }

  @Override
  @Transactional
  public PieceDto createPiece(final User user, final PieceCreateRequestDto createRequestDto) {
    permissionService.validateVisibility(
        createRequestDto.getIsPublic(), createRequestDto.getIsDiscoverable());

    Piece piece = pieceMapper.toEntityFromCreateRequest(createRequestDto);
    piece.setStructure(PieceStructure.emptyFor(piece));
    permissionService.initializeOwnerPermission(piece, user);
    piece = pieceRepository.save(piece);

    PieceMetadataDto pieceMetadataDto = pieceMapper.toMetadataDto(piece);
    PieceMetadataDto creatorPieceMetadataDto =
        pieceMapper.toMetadataDto(piece, PermissionType.OWNER);
    permissionService.notifyCreated(
        piece,
        user.getId(),
        new GeneralPieceNowAvailableEvent(pieceMetadataDto).asDto(),
        new GeneralPieceNowAvailableEvent(creatorPieceMetadataDto).asDto());

    return pieceMapper.toDto(piece);
  }

  @Override
  @Transactional(readOnly = true)
  public PieceDto getPieceById(final User user, final UUID pieceId) {
    Piece piece = getPieceEntityById(pieceId);
    ensureReadableByUser(user, piece);
    return pieceMapper.toDto(piece);
  }

  /**
   * Delete a piece.
   *
   * @return the deleted piece
   */
  @Transactional(rollbackFor = Exception.class)
  protected Piece deletePieceTransaction(final User user, final UUID pieceId) {
    Piece piece = getPieceEntityById(pieceId);
    initialize(piece.getScoreSheets()); // Ensure collection is loaded
    initialize(piece.getPermissions()); // Ensure collection is loaded

    permissionService.ensurePermission(piece, user, EnumSet.of(PermissionType.OWNER));

    pieceRepository.delete(piece);
    pieceRepository.flush();

    return piece;
  }

  @Override
  public void deletePiece(final User user, final UUID pieceId) {
    Piece deletedPiece;
    try {
      deletedPiece = thisProxy.deletePieceTransaction(user, pieceId);
    } catch (DataIntegrityViolationException e) {
      log.warn(
          "Failed to delete piece with id {} due to data integrity violation: {}",
          pieceId,
          e.getMessage());
      throw new BadRequestException(
          "Cannot delete piece because it is still used in at least one room.");
    }

    Collection<UUID> permittedUsers = permissionService.getPermittedUserIds(deletedPiece);
    permissionService.notifyDeleted(
        deletedPiece.isDiscoverable(),
        permittedUsers,
        new GeneralPieceNowUnavailableEvent(pieceId).asDto(),
        Destinations.topicPiece(pieceId),
        new PieceDeletedEvent().asDto());
  }

  @Override
  @Transactional
  public void updatePiece(
      final User user, final UUID pieceId, final PieceUpdateRequestDto updateRequestDto) {
    permissionService.validateVisibility(
        updateRequestDto.isPublic(), updateRequestDto.isDiscoverable());

    Piece piece = getPieceEntityById(pieceId);
    boolean wasDiscoverable = piece.isDiscoverable();
    permissionService.ensureUpdatePermission(
        piece, user, updateRequestDto.isPublic(), updateRequestDto.isDiscoverable());

    pieceMapper.updateEntityFromUpdateRequest(piece, updateRequestDto);
    final Piece savedPiece = pieceRepository.save(piece);

    PieceMetadataDto metadataDto = pieceMapper.toMetadataDto(savedPiece);
    messagingService.send(
        Destinations.topicPiece(pieceId), new PieceMetadataUpdatedEvent(metadataDto).asDto());

    permissionService.notifyMetadataUpdated(
        savedPiece,
        wasDiscoverable,
        new GeneralPieceNowAvailableEvent(metadataDto).asDto(),
        permissionType ->
            new GeneralPieceNowAvailableEvent(pieceMapper.toMetadataDto(savedPiece, permissionType))
                .asDto(),
        new GeneralPieceMetadataUpdatedEvent(metadataDto).asDto(),
        new GeneralPieceNowUnavailableEvent(pieceId).asDto());
  }

  @Override
  @Transactional
  public void updateScoreSheet(
      final User user, final UUID pieceId, final PieceScoreSheetUpdateRequestDto updateRequestDto) {
    Piece piece = getPieceEntityById(pieceId);
    permissionService.ensurePermission(
        piece, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    ScoreSheet scoreSheet = getScoreSheetEntityById(piece, updateRequestDto.scoreSheetId());

    if (updateRequestDto.title() != null) {
      validateScoreSheetTitle(updateRequestDto.title());
      scoreSheet.setTitle(updateRequestDto.title());
    }

    if (updateRequestDto.position() != null) {
      CollectionUtils.updatePosition(
          piece.getScoreSheets(), scoreSheet, updateRequestDto.position());
      pieceRepository.save(piece);
    } else {
      pieceRepository.save(piece);
    }

    ScoreSheetDto scoreSheetDto = scoreSheetMapper.toDto(scoreSheet);
    messagingService.send(
        Destinations.topicPiece(pieceId),
        new PieceScoreSheetUpdatedEvent(scoreSheetDto.getId(), scoreSheetDto).asDto());
  }

  @Override
  @Transactional
  public void removeScoreSheet(
      final User user, final UUID pieceId, final PieceScoreSheetRemoveRequestDto removeRequestDto) {
    Piece piece = getPieceEntityById(pieceId);
    permissionService.ensurePermission(
        piece, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    ScoreSheet scoreSheet = getScoreSheetEntityById(piece, removeRequestDto.scoreSheetId());

    sectionRepository.clearScoreSheetReferences(pieceId, scoreSheet.getId());

    boolean structureModified = false;
    if (piece.getStructure() != null && piece.getStructure().getStructure() != null) {
      var updatedDoc = piece.getStructure().getStructure().copy();
      if (updatedDoc.clearScoreSheetReferences(scoreSheet.getId())) {
        piece.getStructure().setStructure(updatedDoc);
        piece.getStructure().setVersion(piece.getStructure().getVersion() + 1);
        structureModified = true;
      }
    }

    CollectionUtils.removePositioned(piece.getScoreSheets(), scoreSheet);

    pieceRepository.save(piece);

    messagingService.send(
        Destinations.topicPiece(pieceId),
        new PieceScoreSheetRemovedEvent(scoreSheet.getId()).asDto());

    if (structureModified) {
      messagingService.send(
          Destinations.topicPiece(pieceId),
          new PieceStructureUpdatedEvent(pieceStructureMapper.toDto(piece.getStructure())).asDto());
    }
  }

  @Override
  @Transactional
  public void addSection(
      final User user, final UUID pieceId, final PieceSectionAddRequestDto addRequestDto) {
    Piece piece = getPieceEntityById(pieceId);
    permissionService.ensurePermission(
        piece, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    validateSectionName(addRequestDto.name());
    if (addRequestDto.repeatCount() < 1) {
      throw new BadRequestException("Repeat count must be greater than or equal to 1");
    }

    Section section = sectionMapper.toEntityFromCreateRequest(addRequestDto);
    section.setPiece(piece);

    if (addRequestDto.scoreSheetId() != null) {
      ScoreSheet scoreSheet = getScoreSheetEntityById(piece, addRequestDto.scoreSheetId());
      section.setScoreSheet(scoreSheet);
    }

    CollectionUtils.addPositioned(piece.getSections(), section, addRequestDto.position());
    piece = pieceRepository.save(piece);
    section = CollectionUtils.findByPositionOrThrow(piece.getSections(), addRequestDto.position());

    messagingService.send(
        Destinations.topicPiece(pieceId),
        new PieceSectionAddedEvent(sectionMapper.toDto(section)).asDto());
  }

  @Override
  @Transactional
  public void addPermission(
      final User user, final UUID pieceId, final PermissionAddRequestDto addRequestDto) {
    Piece piece = getPieceEntityById(pieceId);
    permissionService.addPermission(
        user,
        piece,
        addRequestDto,
        Destinations.topicPiece(pieceId),
        () -> pieceRepository.save(piece),
        permissionType ->
            new GeneralPieceNowAvailableEvent(pieceMapper.toMetadataDto(piece, permissionType))
                .asDto());
  }

  @Override
  @Transactional
  public void updatePermission(
      final User user, final UUID pieceId, final PermissionUpdateRequestDto updateRequestDto) {
    Piece piece = getPieceEntityById(pieceId);
    permissionService.updatePermission(
        user,
        piece,
        updateRequestDto,
        Destinations.topicPiece(pieceId),
        () -> pieceRepository.save(piece),
        permissionType ->
            new UserPiecePermissionUpdatedEvent(piece.getId(), permissionType).asDto());
  }

  @Override
  @Transactional
  public void removePermission(
      final User user, final UUID pieceId, final PermissionRemoveRequestDto removeRequestDto) {
    Piece piece = getPieceEntityById(pieceId);
    permissionService.removePermission(
        user,
        piece,
        removeRequestDto,
        Destinations.topicPiece(pieceId),
        () -> pieceRepository.save(piece),
        () -> new GeneralPieceNowUnavailableEvent(piece.getId()).asDto(),
        () -> new UserPiecePermissionUpdatedEvent(piece.getId(), null).asDto());
  }

  @Override
  @Transactional
  public void updateSection(
      final User user, final UUID pieceId, final PieceSectionUpdateRequestDto updateRequestDto) {
    if (updateRequestDto.sectionId() == null) {
      throw new BadRequestException("Section id must be provided");
    }
    validateSectionName(updateRequestDto.name());
    if (updateRequestDto.repeatCount() < 1) {
      throw new BadRequestException("Repeat count must be greater than or equal to 1");
    }

    Piece piece = getPieceEntityById(pieceId);
    permissionService.ensurePermission(
        piece, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    Section section = getSectionEntityById(piece, updateRequestDto.sectionId());
    if (!section.getPosition().equals(updateRequestDto.position())) {
      CollectionUtils.updatePosition(piece.getSections(), section, updateRequestDto.position());
    }

    if (updateRequestDto.scoreSheetId() == null) {
      section.setScoreSheet(null);
    } else {
      ScoreSheet scoreSheet = getScoreSheetEntityById(piece, updateRequestDto.scoreSheetId());
      section.setScoreSheet(scoreSheet);
    }

    sectionMapper.updateEntityFromUpdateRequest(section, updateRequestDto);

    pieceRepository.save(piece);

    messagingService.send(
        Destinations.topicPiece(pieceId),
        new PieceSectionUpdatedEvent(section.getId(), sectionMapper.toDto(section)).asDto());
  }

  @Override
  @Transactional
  public void removeSection(
      final User user, final UUID pieceId, final PieceSectionRemoveRequestDto removeRequestDto) {
    Piece piece = getPieceEntityById(pieceId);
    permissionService.ensurePermission(
        piece, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    Section section = getSectionEntityById(piece, removeRequestDto.sectionId());

    CollectionUtils.removePositioned(piece.getSections(), section);
    pieceRepository.save(piece);

    messagingService.send(
        Destinations.topicPiece(pieceId), new PieceSectionRemovedEvent(section.getId()).asDto());
  }

  @Override
  @Transactional
  public List<ScoreSheetDto> uploadScoreSheets(
      final User user, final UUID pieceId, final List<MultipartFile> files) {
    if (files == null || files.isEmpty()) {
      throw new BadRequestException("At least one file must be provided");
    }

    final Piece piece = getPieceEntityById(pieceId);
    permissionService.ensurePermission(
        piece, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    int startPosition = getNextScoreSheetPosition(pieceId);
    List<MultipartFile> nonEmptyFiles =
        files.stream().filter(file -> file != null && !file.isEmpty()).toList();

    if (nonEmptyFiles.isEmpty()) {
      throw new BadRequestException("At least one non-empty file must be provided");
    }

    // Validate all files are PNG before uploading any
    for (MultipartFile file : nonEmptyFiles) {
      validatePngFile(file);
    }

    List<ScoreSheet> scoreSheets =
        IntStream.range(0, nonEmptyFiles.size())
            .mapToObj(
                index -> {
                  MultipartFile file = nonEmptyFiles.get(index);
                  UUID uuid = UUID.randomUUID();
                  int position = startPosition + index;

                  String s3Key = String.format("pieces/%s/sheets/%s.png", pieceId, uuid);
                  String s3Url = s3Service.uploadFile(s3Key, PNG_MEDIA_TYPE, file);

                  return ScoreSheet.builder()
                      .piece(piece)
                      .position(position)
                      .title(createScoreSheetTitle(file, position))
                      .s3Key(s3Key)
                      .imageUrl(s3Url)
                      .build();
                })
            .toList();

    piece.getScoreSheets().addAll(scoreSheets);
    Piece savedPiece = pieceRepository.save(piece);

    List<ScoreSheetDto> scoreSheetDtos =
        scoreSheetMapper.toDtoList(
            savedPiece.getScoreSheets().stream()
                .filter(s -> s.getPosition() >= startPosition)
                .toList());

    scoreSheetDtos.forEach(
        scoreSheetDto ->
            messagingService.send(
                Destinations.topicPiece(pieceId),
                new PieceScoreSheetAddedEvent(scoreSheetDto).asDto()));

    return scoreSheetDtos;
  }
}
