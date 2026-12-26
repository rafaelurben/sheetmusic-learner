/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceStructureDto;

public record PieceStructureUpdatedEvent(PieceStructureDto structure) {

  public static final String TYPE_DISCRIMINATOR = "structure-updated";

  public EventDto<PieceStructureUpdatedEvent> asDto() {
    return new EventDto<>(TYPE_DISCRIMINATOR, this);
  }
}
