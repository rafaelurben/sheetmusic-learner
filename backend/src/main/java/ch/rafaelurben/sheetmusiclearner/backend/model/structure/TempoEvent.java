/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model.structure;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.TempoCurve;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.TempoEventType;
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
public class TempoEvent implements Serializable {
  @Serial private static final long serialVersionUID = 1L;

  private UUID id;
  private TempoEventType type;
  private int startBar;
  private double startBeat;
  private Integer endBar;
  private Double endBeat;
  private Double startBpm;
  private double targetBpm;
  private TempoCurve curve;
  private String label;

  public TempoEvent copy() {
    return TempoEvent.builder()
        .id(id)
        .type(type)
        .startBar(startBar)
        .startBeat(startBeat)
        .endBar(endBar)
        .endBeat(endBeat)
        .startBpm(startBpm)
        .targetBpm(targetBpm)
        .curve(curve)
        .label(label)
        .build();
  }
}
