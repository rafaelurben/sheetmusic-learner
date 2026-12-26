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
public class Volta implements Serializable {
  @Serial private static final long serialVersionUID = 1L;

  private UUID id;
  @Builder.Default private List<Integer> passes = new ArrayList<>();
  private int startBar;
  private int endBar;

  public Volta copy() {
    return Volta.builder()
        .id(id)
        .passes(passes == null ? new ArrayList<>() : new ArrayList<>(passes))
        .startBar(startBar)
        .endBar(endBar)
        .build();
  }
}
