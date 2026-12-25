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
    name = "piece_permissions",
    uniqueConstraints =
        @UniqueConstraint(
            name = "uk_piece_permissions_piece_user",
            columnNames = {"piece_id", "user_id"}))
@Audited
@Getter
@Setter
@NoArgsConstructor
@FieldNameConstants
public class PiecePermission extends Permission {

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "piece_id", nullable = false)
  private Piece piece;

  @Builder
  public PiecePermission(Piece piece, User user, PermissionType permissionType) {
    super(null, user, permissionType);
    this.piece = piece;
  }
}
