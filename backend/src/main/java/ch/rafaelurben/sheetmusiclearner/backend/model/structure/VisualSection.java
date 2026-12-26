/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model.structure;

import ch.rafaelurben.sheetmusiclearner.backend.utils.WithId;
import ch.rafaelurben.sheetmusiclearner.backend.utils.WithPosition;
import java.io.Serial;
import java.io.Serializable;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class VisualSection implements Serializable, WithId<UUID>, WithPosition {
  @Serial private static final long serialVersionUID = 1L;

  private UUID id;
  private Integer position;
  private String name;
  private int startBar;
  private int endBar;
  private UUID scoreSheetId;
  private float posX1;
  private float posY1;
  private float posX2;
  private float posY2;

  public VisualSection copy() {
    return VisualSection.builder()
        .id(id)
        .position(position)
        .name(name)
        .startBar(startBar)
        .endBar(endBar)
        .scoreSheetId(scoreSheetId)
        .posX1(posX1)
        .posY1(posY1)
        .posX2(posX2)
        .posY2(posY2)
        .build();
  }
}
