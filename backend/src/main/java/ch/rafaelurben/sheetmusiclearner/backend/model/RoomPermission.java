/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import jakarta.persistence.*;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldNameConstants;
import org.hibernate.envers.Audited;

@Entity
@Table(
    name = "room_permissions",
    uniqueConstraints =
        @UniqueConstraint(
            name = "uk_room_permissions_room_user",
            columnNames = {"room_id", "user_id"}))
@Audited
@Getter
@Setter
@NoArgsConstructor
@FieldNameConstants
public class RoomPermission extends Permission {

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "room_id", nullable = false)
  private Room room;

  @Builder
  public RoomPermission(Room room, User user, PermissionType permissionType) {
    super(null, user, permissionType);
    this.room = room;
  }
}
