/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.exceptions;

import java.util.Collections;
import java.util.Map;
import lombok.Getter;

@Getter
public abstract class DomainException extends RuntimeException {
  private final ErrorCode errorCode;
  private final Map<String, Object> params;

  protected DomainException(ErrorCode errorCode, String message) {
    this(errorCode, message, Collections.emptyMap());
  }

  protected DomainException(ErrorCode errorCode, String message, Map<String, Object> params) {
    super(message);
    this.errorCode = errorCode;
    this.params = params == null ? Collections.emptyMap() : Map.copyOf(params);
  }
}
