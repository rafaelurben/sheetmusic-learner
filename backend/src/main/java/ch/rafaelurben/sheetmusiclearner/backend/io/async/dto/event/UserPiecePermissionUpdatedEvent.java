/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import java.util.UUID;

public record UserPiecePermissionUpdatedEvent(UUID pieceId, PermissionType userPermissionType) {

  public static final String TYPE_DISCRIMINATOR = "piece-user-permission-updated";

  public EventDto<UserPiecePermissionUpdatedEvent> asDto() {
    return new EventDto<>(TYPE_DISCRIMINATOR, this);
  }
}
