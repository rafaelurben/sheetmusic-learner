/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event;

import ch.rafaelurben.sheetmusiclearner.backend.exceptions.DomainException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ErrorCode;
import java.util.Collections;
import java.util.Map;

public record UserErrorEvent(
    String error, String code, String message, Map<String, Object> params) {

  public static final String TYPE_DISCRIMINATOR = "error";

  public static UserErrorEvent fromException(String errorTitle, DomainException ex) {
    return new UserErrorEvent(
        errorTitle, ex.getErrorCode().name(), ex.getMessage(), ex.getParams());
  }

  public static UserErrorEvent of(String errorTitle, ErrorCode code, String message) {
    return new UserErrorEvent(errorTitle, code.name(), message, Collections.emptyMap());
  }

  public EventDto<UserErrorEvent> asDto() {
    return new EventDto<>(TYPE_DISCRIMINATOR, this);
  }
}
