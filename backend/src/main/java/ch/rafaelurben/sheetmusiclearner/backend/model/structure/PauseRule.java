/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model.structure;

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
public class PauseRule implements Serializable {
  @Serial private static final long serialVersionUID = 1L;

  private UUID id;
  private int afterBar;
  private Integer onPass;

  public PauseRule copy() {
    return PauseRule.builder().id(id).afterBar(afterBar).onPass(onPass).build();
  }
}
