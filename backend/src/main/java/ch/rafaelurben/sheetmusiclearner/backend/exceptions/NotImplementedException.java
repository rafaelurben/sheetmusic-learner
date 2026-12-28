/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.exceptions;

import java.util.Map;

public class NotImplementedException extends DomainException {
  public NotImplementedException(String message) {
    super(ErrorCode.NOT_IMPLEMENTED, message);
  }

  public NotImplementedException(ErrorCode errorCode, String message) {
    super(errorCode, message);
  }

  public NotImplementedException(ErrorCode errorCode, String message, Map<String, Object> params) {
    super(errorCode, message, params);
  }
}
