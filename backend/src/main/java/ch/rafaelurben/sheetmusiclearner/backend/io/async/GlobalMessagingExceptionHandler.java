/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.async;

import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ErrorCode;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.InsufficientPermissionException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.NotImplementedException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.UserNotInitializedException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.EventDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.UserErrorEvent;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.bind.annotation.ControllerAdvice;

/**
 * Global handler for any exceptions in async controllers. Used to map errors to a {@link
 * UserErrorEvent} so the frontend can translate known error codes and fall back to the original
 * message.
 */
@Slf4j
@ControllerAdvice(basePackages = "ch.rafaelurben.sheetmusiclearner.backend.io.async.controller")
public class GlobalMessagingExceptionHandler {

  @MessageExceptionHandler(BadRequestException.class)
  @SendToUser(Destinations.USER_QUEUE_NOTIFICATIONS)
  public EventDto<UserErrorEvent> handleBadRequestException(BadRequestException ex) {
    log.debug("Handling Bad Request Exception", ex);
    return UserErrorEvent.fromException("Bad request", ex).asDto();
  }

  @MessageExceptionHandler(ConstraintViolationException.class)
  @SendToUser(Destinations.USER_QUEUE_NOTIFICATIONS)
  public EventDto<UserErrorEvent> handleConstraintViolationException(
      ConstraintViolationException ex) {
    log.debug("Handling Constraint Violation Exception", ex);
    String errorMessage =
        ex.getConstraintViolations().stream()
            .map(violation -> violation.getPropertyPath() + ": " + violation.getMessage())
            .reduce((msg1, msg2) -> msg1 + "; " + msg2)
            .orElse("Validation error");
    return UserErrorEvent.of("Validation error", ErrorCode.VALIDATION_ERROR, errorMessage).asDto();
  }

  @MessageExceptionHandler(InsufficientPermissionException.class)
  @SendToUser(Destinations.USER_QUEUE_NOTIFICATIONS)
  public EventDto<UserErrorEvent> handleInsufficientPermissionException(
      InsufficientPermissionException ex) {
    log.debug("Handling Insufficient Permission Exception", ex);
    return UserErrorEvent.fromException("Insufficient permissions", ex).asDto();
  }

  @MessageExceptionHandler(ObjectNotFoundException.class)
  @SendToUser(Destinations.USER_QUEUE_NOTIFICATIONS)
  public EventDto<UserErrorEvent> handleObjectNotFoundException(ObjectNotFoundException ex) {
    log.debug("Handling Object Not Found Exception", ex);
    return UserErrorEvent.fromException("Object not found", ex).asDto();
  }

  @MessageExceptionHandler(UserNotInitializedException.class)
  @SendToUser(Destinations.USER_QUEUE_NOTIFICATIONS)
  public EventDto<UserErrorEvent> handleUserNotInitializedException(
      UserNotInitializedException ex) {
    log.debug("Handling User Not Initialized Exception", ex);
    return UserErrorEvent.fromException("User not initialized", ex).asDto();
  }

  @MessageExceptionHandler(NotImplementedException.class)
  @SendToUser(Destinations.USER_QUEUE_NOTIFICATIONS)
  public EventDto<UserErrorEvent> handleNotImplementedException(NotImplementedException ex) {
    log.debug("Handling Not Implemented Exception", ex);
    return UserErrorEvent.fromException("Not implemented", ex).asDto();
  }

  @MessageExceptionHandler(ObjectOptimisticLockingFailureException.class)
  @SendToUser(Destinations.USER_QUEUE_NOTIFICATIONS)
  public EventDto<UserErrorEvent> handleOptimisticLockingFailureException(
      ObjectOptimisticLockingFailureException ex) {
    log.debug("Handling Optimistic Locking Failure Exception", ex);
    return UserErrorEvent.of(
            "Conflict",
            ErrorCode.CONFLICT_OPTIMISTIC_LOCK,
            "The resource was modified concurrently. Please retry.")
        .asDto();
  }

  @MessageExceptionHandler(Exception.class)
  @SendToUser(Destinations.USER_QUEUE_NOTIFICATIONS)
  public EventDto<UserErrorEvent> handleException(RuntimeException ex) {
    log.debug("Handling RuntimeException", ex);
    return UserErrorEvent.of(
            "Internal Server Error", ErrorCode.INTERNAL_SERVER_ERROR, ex.getClass().getSimpleName())
        .asDto();
  }
}
