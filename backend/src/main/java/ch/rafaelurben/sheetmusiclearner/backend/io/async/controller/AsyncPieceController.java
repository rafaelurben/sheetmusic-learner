/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.async.controller;

import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.*;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.service.PieceService;
import ch.rafaelurben.sheetmusiclearner.backend.service.PieceStructureCommandService;
import ch.rafaelurben.sheetmusiclearner.backend.service.UserService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Controller;
import org.springframework.validation.annotation.Validated;

@Controller
@RequiredArgsConstructor
@Slf4j
public class AsyncPieceController {

  private final PieceService pieceService;
  private final PieceStructureCommandService pieceStructureCommandService;
  private final UserService userService;

  @MessageMapping("/piece.{pieceId}/update")
  public void handlePieceUpdate(
      @DestinationVariable UUID pieceId, @Validated @Payload PieceUpdateRequestDto dto) {
    User user = userService.getCurrentUserEntity();
    pieceService.updatePiece(user, pieceId, dto);
    log.debug("Updated piece {}: {}", pieceId, dto);
  }

  @MessageMapping("/piece.{pieceId}/score-sheet/update")
  public void handleScoreSheetUpdate(
      @DestinationVariable UUID pieceId, @Validated @Payload PieceScoreSheetUpdateRequestDto dto) {
    User user = userService.getCurrentUserEntity();
    pieceService.updateScoreSheet(user, pieceId, dto);
    log.debug("Updated score sheet for piece {}: {}", pieceId, dto);
  }

  @MessageMapping("/piece.{pieceId}/score-sheet/delete")
  public void handleScoreSheetDelete(
      @DestinationVariable UUID pieceId, @Validated @Payload PieceScoreSheetRemoveRequestDto dto) {
    User user = userService.getCurrentUserEntity();
    pieceService.removeScoreSheet(user, pieceId, dto);
    log.debug("Deleted score sheet for piece {}: {}", pieceId, dto);
  }

  @MessageMapping("/piece.{pieceId}/structure/command")
  public void handleStructureCommand(
      @DestinationVariable UUID pieceId, @Validated @Payload PieceStructureCommandRequestDto dto) {
    User user = userService.getCurrentUserEntity();
    pieceStructureCommandService.applyCommand(user, pieceId, dto);
    log.debug("Applied structure command {} for piece {}", dto.getClass().getSimpleName(), pieceId);
  }

  @MessageMapping("/piece.{pieceId}/permission/add")
  public void handlePermissionAdd(
      @DestinationVariable UUID pieceId, @Validated @Payload PermissionAddRequestDto dto) {
    User user = userService.getCurrentUserEntity();
    pieceService.addPermission(user, pieceId, dto);
    log.debug("Added permission for piece {}: {}", pieceId, dto);
  }

  @MessageMapping("/piece.{pieceId}/permission/update")
  public void handlePermissionUpdate(
      @DestinationVariable UUID pieceId, @Validated @Payload PermissionUpdateRequestDto dto) {
    User user = userService.getCurrentUserEntity();
    pieceService.updatePermission(user, pieceId, dto);
    log.debug("Updated permission for piece {}: {}", pieceId, dto);
  }

  @MessageMapping("/piece.{pieceId}/permission/remove")
  public void handlePermissionRemove(
      @DestinationVariable UUID pieceId, @Validated @Payload PermissionRemoveRequestDto dto) {
    User user = userService.getCurrentUserEntity();
    pieceService.removePermission(user, pieceId, dto);
    log.debug("Removed permission for piece {}: {}", pieceId, dto);
  }
}
