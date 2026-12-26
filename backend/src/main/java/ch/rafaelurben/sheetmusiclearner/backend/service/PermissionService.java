/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.EventDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PermissionAddRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PermissionRemoveRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PermissionUpdateRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.model.Permissible;
import ch.rafaelurben.sheetmusiclearner.backend.model.Permission;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destination;
import java.util.Collection;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;

/** Generic service for managing visibility and ACL permissions on pieces and rooms. */
public interface PermissionService {

  void validateVisibility(Boolean isPublic, Boolean isDiscoverable);

  boolean hasAnyPermission(Permissible<?> target, User user);

  boolean hasPermission(Permissible<?> target, User user, Set<PermissionType> allowedPermissions);

  boolean isDirectlyReadable(Permissible<?> target, User user);

  void ensureReadable(Permissible<?> target, User user);

  void ensurePermission(Permissible<?> target, User user, Set<PermissionType> allowedPermissions);

  void ensureUpdatePermission(
      Permissible<?> target, User user, Boolean nextIsPublic, Boolean nextIsDiscoverable);

  <T extends Permissible<P>, P extends Permission> void initializeOwnerPermission(
      T target, User owner);

  Map<UUID, PermissionType> getPiecePermissionsForUser(User user);

  Map<UUID, PermissionType> getRoomPermissionsForUser(User user);

  Collection<UUID> getPermittedUserIds(Permissible<?> target);

  <T extends Permissible<P>, P extends Permission> void addPermission(
      User actor,
      T target,
      PermissionAddRequestDto addRequestDto,
      Destination topicDestination,
      Runnable saveTarget,
      Function<PermissionType, EventDto<?>> nowAvailableEventForPermission);

  <T extends Permissible<P>, P extends Permission> void updatePermission(
      User actor,
      T target,
      PermissionUpdateRequestDto updateRequestDto,
      Destination topicDestination,
      Runnable saveTarget,
      Function<PermissionType, EventDto<?>> userPermissionUpdatedEvent);

  <T extends Permissible<P>, P extends Permission> void removePermission(
      User actor,
      T target,
      PermissionRemoveRequestDto removeRequestDto,
      Destination topicDestination,
      Runnable saveTarget,
      Supplier<EventDto<?>> nowUnavailableEvent,
      Supplier<EventDto<?>> userPermissionClearedEvent);

  void notifyCreated(
      Permissible<?> target,
      UUID creatorId,
      EventDto<?> publicNowAvailableEvent,
      EventDto<?> creatorNowAvailableEvent);

  void notifyDeleted(
      boolean wasDiscoverable,
      Collection<UUID> permittedUserIds,
      EventDto<?> nowUnavailableEvent,
      Destination topicDestination,
      EventDto<?> deletedEvent);

  void notifyMetadataUpdated(
      Permissible<?> target,
      boolean wasDiscoverable,
      EventDto<?> publicNowAvailableEvent,
      Function<PermissionType, EventDto<?>> permittedUserNowAvailableEvent,
      EventDto<?> metadataUpdatedEvent,
      EventDto<?> nowUnavailableEvent);

  void notifyMetadataChanged(Permissible<?> target, EventDto<?> metadataUpdatedEvent);
}
