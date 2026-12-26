/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import java.util.UUID;

public record UserRoomPermissionUpdatedEvent(UUID roomId, PermissionType userPermissionType) {

  public static final String TYPE_DISCRIMINATOR = "room-user-permission-updated";

  public EventDto<UserRoomPermissionUpdatedEvent> asDto() {
    return new EventDto<>(TYPE_DISCRIMINATOR, this);
  }
}
