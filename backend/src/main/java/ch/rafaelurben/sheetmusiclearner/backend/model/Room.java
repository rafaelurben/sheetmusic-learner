/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import jakarta.persistence.*;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.*;
import org.hibernate.envers.Audited;
import org.hibernate.envers.NotAudited;

@Entity
@Table(name = "rooms")
@Audited
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public non-sealed class Room extends BaseEntity implements Permissible<RoomPermission> {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  // Metadata

  @Column(name = "title", nullable = false)
  private String title;

  // Access Control

  @Column(name = "is_public", nullable = false)
  @Builder.Default
  private Boolean isPublic = true;

  @Column(name = "is_discoverable", nullable = false)
  @Builder.Default
  private Boolean isDiscoverable = false;

  // Playback config

  @Column(name = "tempo_multiplier", nullable = false)
  @DecimalMin("0.01")
  @DecimalMax("10.0")
  @Builder.Default
  private Float tempoMultiplier = 1.0f;

  @Column(name = "count_in", nullable = false)
  @Builder.Default
  private Boolean countIn = true;

  // Playback state

  @Column(name = "playing", nullable = false)
  @Builder.Default
  private Boolean playing = false;

  @Column(name = "last_play_section_position")
  @Min(0)
  private Integer lastPlaySectionPosition;

  @Column(name = "last_play_timestamp")
  private Instant lastPlayTimestamp;

  // Relationships

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "piece_id")
  private Piece piece;

  @NotAudited
  @OneToMany(mappedBy = RoomPermission.Fields.room, cascade = CascadeType.ALL, orphanRemoval = true)
  private List<RoomPermission> permissions;

  @NotAudited
  @OneToMany(mappedBy = RoomUser.Fields.room, cascade = CascadeType.ALL, orphanRemoval = true)
  private List<RoomUser> roomUsers;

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
  public RoomPermission createPermission(User user, PermissionType permissionType) {
    return RoomPermission.builder().room(this).user(user).permissionType(permissionType).build();
  }

  public boolean isPlaying() {
    return Boolean.TRUE.equals(playing);
  }

  public boolean isCountIn() {
    return Boolean.TRUE.equals(countIn);
  }
}
