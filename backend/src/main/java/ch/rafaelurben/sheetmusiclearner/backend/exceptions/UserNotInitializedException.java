/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.exceptions;

import java.util.Map;

public class UserNotInitializedException extends DomainException {
  public UserNotInitializedException(String message) {
    super(ErrorCode.USER_NOT_INITIALIZED, message);
  }

  public UserNotInitializedException(ErrorCode errorCode, String message) {
    super(errorCode, message);
  }

  public UserNotInitializedException(
      ErrorCode errorCode, String message, Map<String, Object> params) {
    super(errorCode, message, params);
  }
}
