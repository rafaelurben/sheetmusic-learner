/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.sync;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.ErrorDto;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.DomainException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.InsufficientPermissionException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.NotImplementedException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.UserNotInitializedException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Global handler for any exceptions in REST controllers. Maps domain exceptions to an {@link
 * ErrorDto} containing both a machine-readable error code for frontend i18n and the original
 * human-readable message as fallback.
 */
@RestControllerAdvice(basePackages = "ch.rafaelurben.sheetmusiclearner.backend.io.sync.controller")
public class GlobalRestExceptionHandler {

  private static ErrorDto toErrorDto(DomainException ex) {
    ErrorDto dto = new ErrorDto(ex.getErrorCode().name(), ex.getMessage());
    if (!ex.getParams().isEmpty()) {
      dto.setParams(ex.getParams());
    }
    return dto;
  }

  @ExceptionHandler(BadRequestException.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  public ErrorDto handleBadRequestException(BadRequestException ex) {
    return toErrorDto(ex);
  }

  @ExceptionHandler(InsufficientPermissionException.class)
  @ResponseStatus(HttpStatus.FORBIDDEN)
  public ErrorDto handleInsufficientPermissionException(InsufficientPermissionException ex) {
    return toErrorDto(ex);
  }

  @ExceptionHandler(ObjectNotFoundException.class)
  @ResponseStatus(HttpStatus.NOT_FOUND)
  public ErrorDto handleObjectNotFoundException(ObjectNotFoundException ex) {
    return toErrorDto(ex);
  }

  @ExceptionHandler(UserNotInitializedException.class)
  @ResponseStatus(HttpStatus.PRECONDITION_FAILED)
  public ErrorDto handleUserNotInitializedException(UserNotInitializedException ex) {
    return toErrorDto(ex);
  }

  @ExceptionHandler(NotImplementedException.class)
  @ResponseStatus(HttpStatus.NOT_IMPLEMENTED)
  public ErrorDto handleNotImplementedException(NotImplementedException ex) {
    return toErrorDto(ex);
  }
}
