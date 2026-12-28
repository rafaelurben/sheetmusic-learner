/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.sync;

import static org.assertj.core.api.Assertions.assertThat;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.ErrorDto;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ErrorCode;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.GlobalMessagingExceptionHandler;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.EventDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.UserErrorEvent;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

class GlobalExceptionHandlersTest {

  private final GlobalRestExceptionHandler restHandler = new GlobalRestExceptionHandler();
  private final GlobalMessagingExceptionHandler messagingHandler =
      new GlobalMessagingExceptionHandler();

  @Test
  void testRestHandlerReturnsCodeMessageAndParams() {
    BadRequestException ex =
        new BadRequestException(
            ErrorCode.SCORESHEET_FILE_NOT_PNG,
            "File 'test.pdf' is not a PNG image.",
            Map.of("filename", "test.pdf"));

    ErrorDto dto = restHandler.handleBadRequestException(ex);

    assertThat(dto.getCode()).isEqualTo("SCORESHEET_FILE_NOT_PNG");
    assertThat(dto.getMessage()).isEqualTo("File 'test.pdf' is not a PNG image.");
    assertThat(dto.getParams()).containsEntry("filename", "test.pdf");
  }

  @Test
  void testRestHandlerDefaultsCodeForPlainMessageException() {
    BadRequestException ex = new BadRequestException("Plain fallback error");

    ErrorDto dto = restHandler.handleBadRequestException(ex);

    assertThat(dto.getCode()).isEqualTo("BAD_REQUEST");
    assertThat(dto.getMessage()).isEqualTo("Plain fallback error");
  }

  @Test
  void testMessagingHandlerIncludesCodeAndFallbackMessage() {
    EventDto<UserErrorEvent> event =
        messagingHandler.handleOptimisticLockingFailureException(
            new ObjectOptimisticLockingFailureException("Piece", "id"));

    assertThat(event.type()).isEqualTo(UserErrorEvent.TYPE_DISCRIMINATOR);
    assertThat(event.payload().error()).isEqualTo("Conflict");
    assertThat(event.payload().code()).isEqualTo("CONFLICT_OPTIMISTIC_LOCK");
    assertThat(event.payload().message())
        .isEqualTo("The resource was modified concurrently. Please retry.");
  }
}
