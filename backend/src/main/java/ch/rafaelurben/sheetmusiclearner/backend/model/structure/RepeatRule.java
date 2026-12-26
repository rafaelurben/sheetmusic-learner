/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model.structure;

import java.io.Serial;
import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RepeatRule implements Serializable {
  @Serial private static final long serialVersionUID = 1L;

  private UUID id;
  private int startBar;
  private int endBar;
  @Builder.Default private int repeatCount = 2;
  @Builder.Default private List<Volta> voltas = new ArrayList<>();

  public RepeatRule copy() {
    return RepeatRule.builder()
        .id(id)
        .startBar(startBar)
        .endBar(endBar)
        .repeatCount(repeatCount)
        .voltas(
            voltas == null
                ? new ArrayList<>()
                : new ArrayList<>(voltas.stream().map(Volta::copy).toList()))
        .build();
  }
}
