/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model;

import ch.rafaelurben.sheetmusiclearner.backend.model.structure.PieceStructureDocument;
import jakarta.persistence.*;
import java.util.UUID;
import lombok.*;
import lombok.experimental.FieldNameConstants;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.envers.Audited;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "piece_structures")
@Audited
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@FieldNameConstants
@Builder
public class PieceStructure extends BaseEntity {

  @Id
  @Column(name = "piece_id")
  private UUID pieceId;

  @OneToOne(fetch = FetchType.LAZY)
  @MapsId
  @JoinColumn(name = "piece_id", nullable = false)
  private Piece piece;

  @Column(name = "version", nullable = false)
  @Builder.Default
  private Integer version = 0;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "structure", nullable = false)
  @Builder.Default
  private PieceStructureDocument structure = PieceStructureDocument.empty();

  public static PieceStructure emptyFor(Piece piece) {
    return PieceStructure.builder()
        .piece(piece)
        .version(0)
        .structure(PieceStructureDocument.empty())
        .build();
  }
}
