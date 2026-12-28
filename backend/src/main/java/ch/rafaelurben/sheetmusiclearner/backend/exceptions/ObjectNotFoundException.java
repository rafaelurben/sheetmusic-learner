/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.exceptions;

import java.util.Map;

public class ObjectNotFoundException extends DomainException {
  public ObjectNotFoundException(String message) {
    super(ErrorCode.OBJECT_NOT_FOUND, message);
  }

  public ObjectNotFoundException(ErrorCode errorCode, String message) {
    super(errorCode, message);
  }

  public ObjectNotFoundException(ErrorCode errorCode, String message, Map<String, Object> params) {
    super(errorCode, message, params);
  }
}
