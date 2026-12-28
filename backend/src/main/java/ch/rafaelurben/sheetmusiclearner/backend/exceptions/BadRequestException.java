/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.exceptions;

import java.util.Map;

public class BadRequestException extends DomainException {
  public BadRequestException(String message) {
    super(ErrorCode.BAD_REQUEST, message);
  }

  public BadRequestException(ErrorCode errorCode, String message) {
    super(errorCode, message);
  }

  public BadRequestException(ErrorCode errorCode, String message, Map<String, Object> params) {
    super(errorCode, message, params);
  }
}
