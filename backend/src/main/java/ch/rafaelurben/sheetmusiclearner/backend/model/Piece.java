/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import jakarta.persistence.*;
import java.util.List;
import java.util.UUID;
import lombok.*;
import lombok.experimental.FieldNameConstants;
import org.hibernate.envers.Audited;
import org.hibernate.envers.NotAudited;

@Entity
@Table(name = "pieces")
@Audited
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@FieldNameConstants
@Builder
public non-sealed class Piece extends BaseEntity implements Permissible<PiecePermission> {

  @Id @AssignedOrGeneratedUuid private UUID id;

  // Metadata

  @Column(name = "title", nullable = false)
  private String title;

  @Column(name = "composer")
  private String composer;

  @Column(name = "year", nullable = false)
  private String year;

  @Column(name = "description", nullable = false)
  private String description;

  @Column(name = "difficulty")
  private String difficulty;

  @Column(name = "bpm_range")
  private String bpmRange;

  // Access Control

  @Column(name = "is_public", nullable = false)
  @Builder.Default
  private Boolean isPublic = false;

  @Column(name = "is_discoverable", nullable = false)
  @Builder.Default
  private Boolean isDiscoverable = false;

  // Relationships

  @OneToMany(mappedBy = ScoreSheet.Fields.piece, cascade = CascadeType.ALL, orphanRemoval = true)
  @OrderBy("position ASC")
  private List<ScoreSheet> scoreSheets;

  @OneToOne(
      mappedBy = PieceStructure.Fields.piece,
      cascade = CascadeType.ALL,
      orphanRemoval = true,
      fetch = FetchType.LAZY)
  private PieceStructure structure;

  @OneToMany(mappedBy = Section.Fields.piece, cascade = CascadeType.ALL, orphanRemoval = true)
  @OrderBy("position ASC")
  private List<Section> sections;

  @NotAudited
  @OneToMany(
      mappedBy = PiecePermission.Fields.piece,
      cascade = CascadeType.ALL,
      orphanRemoval = true)
  private List<PiecePermission> permissions;

  // Helpers

  @Override
  public boolean isPublic() {
    return Boolean.TRUE.equals(isPublic);
  }

  @Override
  public boolean isDiscoverable() {
    return Boolean.TRUE.equals(isDiscoverable);
  }

  @Override
  public PiecePermission createPermission(User user, PermissionType permissionType) {
    return PiecePermission.builder().piece(this).user(user).permissionType(permissionType).build();
  }
}
