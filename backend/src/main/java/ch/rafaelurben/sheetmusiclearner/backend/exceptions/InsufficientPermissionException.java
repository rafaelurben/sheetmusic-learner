/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.exceptions;

import java.util.Map;

public class InsufficientPermissionException extends DomainException {
  public InsufficientPermissionException(String message) {
    super(ErrorCode.INSUFFICIENT_PERMISSION, message);
  }

  public InsufficientPermissionException(ErrorCode errorCode, String message) {
    super(errorCode, message);
  }

  public InsufficientPermissionException(
      ErrorCode errorCode, String message, Map<String, Object> params) {
    super(errorCode, message, params);
  }
}
