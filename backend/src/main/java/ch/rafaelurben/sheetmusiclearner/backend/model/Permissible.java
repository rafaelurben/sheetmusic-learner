/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import ch.rafaelurben.sheetmusiclearner.backend.utils.WithId;
import java.util.List;
import java.util.UUID;

public sealed interface Permissible<P extends Permission> extends WithId<UUID> permits Piece, Room {

  Boolean getIsPublic();

  void setIsPublic(Boolean isPublic);

  boolean isPublic();

  Boolean getIsDiscoverable();

  void setIsDiscoverable(Boolean isDiscoverable);

  boolean isDiscoverable();

  List<P> getPermissions();

  void setPermissions(List<P> permissions);

  P createPermission(User user, PermissionType permissionType);
}
