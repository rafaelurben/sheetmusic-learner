/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ErrorCode;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.InsufficientPermissionException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.EventDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PermissionAddedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PermissionRemovedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PermissionUpdatedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PermissionAddRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PermissionRemoveRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PermissionUpdateRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.UserMapper;
import ch.rafaelurben.sheetmusiclearner.backend.model.*;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PermissionRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.UserRepository;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destination;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import java.util.*;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class PermissionServiceImpl implements PermissionService {

  private final PermissionRepository permissionRepository;
  private final UserRepository userRepository;
  private final UserMapper userMapper;
  private final MessagingService messagingService;

  private String resourceName(Permissible<?> target) {
    return switch (target) {
      case Piece ignored -> "piece";
      case Room ignored -> "room";
    };
  }

  private String capitalizedResourceName(Permissible<?> target) {
    return switch (target) {
      case Piece ignored -> "Piece";
      case Room ignored -> "Room";
    };
  }

  private long countOwners(Permissible<?> target) {
    return switch (target) {
      case Piece piece ->
          permissionRepository.countByPieceIdAndPermissionType(piece.getId(), PermissionType.OWNER);
      case Room room ->
          permissionRepository.countByRoomIdAndPermissionType(room.getId(), PermissionType.OWNER);
    };
  }

  private User getUserEntityById(final UUID userId) {
    return userRepository
        .findById(userId)
        .orElseThrow(() -> new ObjectNotFoundException("User not found"));
  }

  private <T extends Permissible<P>, P extends Permission> P getPermissionEntityByUserId(
      final T target, final UUID userId) {
    return target.getPermissions().stream()
        .filter(perm -> perm.getUser().getId().equals(userId))
        .findFirst()
        .orElseThrow(
            () ->
                new ObjectNotFoundException(
                    capitalizedResourceName(target) + " permission not found"));
  }

  private void ensurePermissionModificationAllowed(
      final User actor,
      final Permissible<?> target,
      final UUID targetUserId,
      final PermissionType permissionType) {
    if (targetUserId == null) {
      throw new BadRequestException("User id must be provided");
    }
    if (permissionType == null) {
      throw new BadRequestException("Permission type must be provided");
    }

    ensurePermission(target, actor, EnumSet.of(PermissionType.OWNER));

    if (actor.getId().equals(targetUserId)) {
      throw new BadRequestException(
          ErrorCode.PERMISSION_SELF_MODIFY, "You cannot modify your own permission");
    }
  }

  private void ensureOwnerWouldRemain(
      final Permissible<?> target,
      final PermissionType currentPermissionType,
      final PermissionType nextPermissionType) {
    boolean losingOwnerRole =
        currentPermissionType == PermissionType.OWNER && nextPermissionType != PermissionType.OWNER;
    if (!losingOwnerRole) {
      return;
    }

    if (countOwners(target) <= 1) {
      throw new BadRequestException(
          ErrorCode.PERMISSION_LAST_OWNER,
          capitalizedResourceName(target) + " must always have at least one owner",
          Map.of("resource", resourceName(target)));
    }
  }

  @Override
  public void validateVisibility(final Boolean isPublic, final Boolean isDiscoverable) {
    if (isPublic == null) {
      throw new BadRequestException("isPublic must be provided");
    }
    if (isDiscoverable == null) {
      throw new BadRequestException("isDiscoverable must be provided");
    }
    if (isDiscoverable && !isPublic) {
      throw new BadRequestException(
          ErrorCode.VISIBILITY_DISCOVERABLE_REQUIRES_PUBLIC,
          "A resource cannot be discoverable without being public");
    }
  }

  @Override
  public boolean hasAnyPermission(final Permissible<?> target, final User user) {
    return switch (target) {
      case Piece piece ->
          permissionRepository.existsByPieceIdAndUserId(piece.getId(), user.getId());
      case Room room -> permissionRepository.existsByRoomIdAndUserId(room.getId(), user.getId());
    };
  }

  @Override
  public boolean hasPermission(
      final Permissible<?> target, final User user, final Set<PermissionType> allowedPermissions) {
    return switch (target) {
      case Piece piece ->
          permissionRepository.existsByPieceIdAndUserIdAndPermissionTypeIn(
              piece.getId(), user.getId(), allowedPermissions);
      case Room room ->
          permissionRepository.existsByRoomIdAndUserIdAndPermissionTypeIn(
              room.getId(), user.getId(), allowedPermissions);
    };
  }

  @Override
  public boolean isDirectlyReadable(final Permissible<?> target, final User user) {
    return target.isPublic() || hasAnyPermission(target, user);
  }

  @Override
  public void ensureReadable(final Permissible<?> target, final User user) {
    if (!isDirectlyReadable(target, user)) {
      ErrorCode code =
          target instanceof Piece ? ErrorCode.PIECE_VIEW_FORBIDDEN : ErrorCode.ROOM_VIEW_FORBIDDEN;
      throw new InsufficientPermissionException(
          code, "You do not have permission to view this " + resourceName(target));
    }
  }

  @Override
  public void ensurePermission(
      final Permissible<?> target, final User user, final Set<PermissionType> allowedPermissions) {
    if (!hasPermission(target, user, allowedPermissions)) {
      ErrorCode code =
          target instanceof Piece
              ? ErrorCode.PIECE_MODIFY_FORBIDDEN
              : ErrorCode.ROOM_MODIFY_FORBIDDEN;
      throw new InsufficientPermissionException(
          code, "You do not have permission to modify this " + resourceName(target));
    }
  }

  @Override
  public void ensureUpdatePermission(
      final Permissible<?> target,
      final User user,
      final Boolean nextIsPublic,
      final Boolean nextIsDiscoverable) {
    boolean visibilityChanged =
        target.isPublic() != Boolean.TRUE.equals(nextIsPublic)
            || target.isDiscoverable() != Boolean.TRUE.equals(nextIsDiscoverable);
    if (visibilityChanged) {
      ensurePermission(target, user, EnumSet.of(PermissionType.OWNER));
    } else {
      ensurePermission(target, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));
    }
  }

  @Override
  public <T extends Permissible<P>, P extends Permission> void initializeOwnerPermission(
      final T target, final User owner) {
    P permission = target.createPermission(owner, PermissionType.OWNER);
    target.setPermissions(new ArrayList<>(List.of(permission)));
  }

  @Override
  public Map<UUID, PermissionType> getPiecePermissionsForUser(final User user) {
    return permissionRepository.findPiecePermissionsByUserId(user.getId()).stream()
        .collect(
            Collectors.toMap(
                PermissionRepository.TargetPermissionProjection::getTargetId,
                PermissionRepository.TargetPermissionProjection::getPermissionType));
  }

  @Override
  public Map<UUID, PermissionType> getRoomPermissionsForUser(final User user) {
    return permissionRepository.findRoomPermissionsByUserId(user.getId()).stream()
        .collect(
            Collectors.toMap(
                PermissionRepository.TargetPermissionProjection::getTargetId,
                PermissionRepository.TargetPermissionProjection::getPermissionType));
  }

  @Override
  public Collection<UUID> getPermittedUserIds(final Permissible<?> target) {
    return target.getPermissions().stream().map(Permission::getUser).map(User::getId).toList();
  }

  @Override
  public <T extends Permissible<P>, P extends Permission> void addPermission(
      final User actor,
      final T target,
      final PermissionAddRequestDto addRequestDto,
      final Destination topicDestination,
      final Runnable saveTarget,
      final Function<PermissionType, EventDto<?>> nowAvailableEventForPermission) {
    ensurePermissionModificationAllowed(
        actor, target, addRequestDto.userId(), addRequestDto.permissionType());

    User targetUser = getUserEntityById(addRequestDto.userId());
    if (hasAnyPermission(target, targetUser)) {
      throw new BadRequestException(
          ErrorCode.PERMISSION_ALREADY_EXISTS,
          "User already has permission for this " + resourceName(target),
          Map.of("resource", resourceName(target)));
    }

    P permission = target.createPermission(targetUser, addRequestDto.permissionType());
    target.getPermissions().add(permission);
    saveTarget.run();

    messagingService.send(
        topicDestination,
        new PermissionAddedEvent(userMapper.toDto(targetUser), addRequestDto.permissionType())
            .asDto());

    messagingService.sendToUser(
        targetUser.getId(), nowAvailableEventForPermission.apply(addRequestDto.permissionType()));
  }

  @Override
  public <T extends Permissible<P>, P extends Permission> void updatePermission(
      final User actor,
      final T target,
      final PermissionUpdateRequestDto updateRequestDto,
      final Destination topicDestination,
      final Runnable saveTarget,
      final Function<PermissionType, EventDto<?>> userPermissionUpdatedEvent) {
    ensurePermissionModificationAllowed(
        actor, target, updateRequestDto.userId(), updateRequestDto.permissionType());

    P permission = getPermissionEntityByUserId(target, updateRequestDto.userId());
    ensureOwnerWouldRemain(
        target, permission.getPermissionType(), updateRequestDto.permissionType());

    permission.setPermissionType(updateRequestDto.permissionType());
    saveTarget.run();

    messagingService.send(
        topicDestination,
        new PermissionUpdatedEvent(updateRequestDto.userId(), updateRequestDto.permissionType())
            .asDto());

    messagingService.sendToUser(
        updateRequestDto.userId(),
        userPermissionUpdatedEvent.apply(updateRequestDto.permissionType()));
  }

  @Override
  public <T extends Permissible<P>, P extends Permission> void removePermission(
      final User actor,
      final T target,
      final PermissionRemoveRequestDto removeRequestDto,
      final Destination topicDestination,
      final Runnable saveTarget,
      final Supplier<EventDto<?>> nowUnavailableEvent,
      final Supplier<EventDto<?>> userPermissionClearedEvent) {
    ensurePermissionModificationAllowed(
        actor, target, removeRequestDto.userId(), PermissionType.READER);

    P permission = getPermissionEntityByUserId(target, removeRequestDto.userId());
    ensureOwnerWouldRemain(target, permission.getPermissionType(), null);
    target.getPermissions().remove(permission);
    saveTarget.run();

    messagingService.send(
        topicDestination, new PermissionRemovedEvent(removeRequestDto.userId()).asDto());

    if (!target.isDiscoverable()) {
      messagingService.sendToUser(removeRequestDto.userId(), nowUnavailableEvent.get());
    } else {
      messagingService.sendToUser(removeRequestDto.userId(), userPermissionClearedEvent.get());
    }
  }

  @Override
  public void notifyCreated(
      final Permissible<?> target,
      final UUID creatorId,
      final EventDto<?> publicNowAvailableEvent,
      final EventDto<?> creatorNowAvailableEvent) {
    if (target.isDiscoverable()) {
      messagingService.send(Destinations.topicGeneral(), publicNowAvailableEvent);
    }
    messagingService.sendToUser(creatorId, creatorNowAvailableEvent);
  }

  @Override
  public void notifyDeleted(
      final boolean wasDiscoverable,
      final Collection<UUID> permittedUserIds,
      final EventDto<?> nowUnavailableEvent,
      final Destination topicDestination,
      final EventDto<?> deletedEvent) {
    if (wasDiscoverable) {
      messagingService.send(Destinations.topicGeneral(), nowUnavailableEvent);
    } else {
      messagingService.sendToUsers(permittedUserIds, nowUnavailableEvent);
    }
    messagingService.send(topicDestination, deletedEvent);
  }

  @Override
  public void notifyMetadataUpdated(
      final Permissible<?> target,
      final boolean wasDiscoverable,
      final EventDto<?> publicNowAvailableEvent,
      final Function<PermissionType, EventDto<?>> permittedUserNowAvailableEvent,
      final EventDto<?> metadataUpdatedEvent,
      final EventDto<?> nowUnavailableEvent) {
    boolean isNowDiscoverable = target.isDiscoverable();
    if (wasDiscoverable && !isNowDiscoverable) {
      messagingService.send(Destinations.topicGeneral(), nowUnavailableEvent);
      for (Permission permission : target.getPermissions()) {
        messagingService.sendToUser(
            permission.getUser().getId(),
            permittedUserNowAvailableEvent.apply(permission.getPermissionType()));
      }
    } else if (!wasDiscoverable && isNowDiscoverable) {
      messagingService.send(Destinations.topicGeneral(), publicNowAvailableEvent);
      messagingService.sendToUsers(getPermittedUserIds(target), metadataUpdatedEvent);
    } else if (isNowDiscoverable) {
      messagingService.send(Destinations.topicGeneral(), metadataUpdatedEvent);
    } else {
      messagingService.sendToUsers(getPermittedUserIds(target), metadataUpdatedEvent);
    }
  }

  @Override
  public void notifyMetadataChanged(
      final Permissible<?> target, final EventDto<?> metadataUpdatedEvent) {
    if (target.isDiscoverable()) {
      messagingService.send(Destinations.topicGeneral(), metadataUpdatedEvent);
    } else {
      messagingService.sendToUsers(getPermittedUserIds(target), metadataUpdatedEvent);
    }
  }
}
