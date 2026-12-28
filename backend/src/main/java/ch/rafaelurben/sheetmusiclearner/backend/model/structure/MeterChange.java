/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model.structure;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.BpmDisplayUnit;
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
public class MeterChange implements Serializable {
  @Serial private static final long serialVersionUID = 1L;

  private UUID id;
  private int startBar;
  private int numerator;
  private int denominator;
  private String beatPattern;
  private BpmDisplayUnit bpmDisplayUnit;

  public MeterChange copy() {
    return MeterChange.builder()
        .id(id)
        .startBar(startBar)
        .numerator(numerator)
        .denominator(denominator)
        .beatPattern(beatPattern)
        .bpmDisplayUnit(bpmDisplayUnit)
        .build();
  }
}
