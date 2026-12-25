/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.async.controller;

import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.*;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.service.RoomService;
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
public class AsyncRoomController {

  private final UserService userService;
  private final RoomService roomService;

  @MessageMapping("/room.{roomId}/chat")
  public void handleRoomChat(
      @DestinationVariable UUID roomId, @Validated @Payload RoomChatMessageRequestDto dto) {
    User user = userService.getCurrentUserEntity();

    log.debug(
        "Received chat message from user {} in room {}: {}", user.getId(), roomId, dto.message());

    roomService.sendChatMessage(user, roomId, dto);
  }

  @MessageMapping("/room.{roomId}/update")
  public void handleRoomUpdate(
      @DestinationVariable UUID roomId, @Validated @Payload RoomUpdateRequestDto dto) {
    User user = userService.getCurrentUserEntity();

    log.debug("Received room update for room {}: {}", roomId, dto);

    roomService.updateRoom(user, roomId, dto);
  }

  @MessageMapping("/room.{roomId}/change-piece")
  public void handleChangePiece(
      @DestinationVariable UUID roomId, @Validated @Payload RoomChangePieceRequestDto dto) {
    User user = userService.getCurrentUserEntity();

    log.debug("Received change-piece for room {}: {}", roomId, dto);

    roomService.changePiece(user, roomId, dto);
  }

  @MessageMapping("/room.{roomId}/permission/add")
  public void handlePermissionAdd(
      @DestinationVariable UUID roomId, @Validated @Payload PermissionAddRequestDto dto) {
    User user = userService.getCurrentUserEntity();
    roomService.addPermission(user, roomId, dto);
    log.debug("Added permission for room {}: {}", roomId, dto);
  }

  @MessageMapping("/room.{roomId}/permission/update")
  public void handlePermissionUpdate(
      @DestinationVariable UUID roomId, @Validated @Payload PermissionUpdateRequestDto dto) {
    User user = userService.getCurrentUserEntity();
    roomService.updatePermission(user, roomId, dto);
    log.debug("Updated permission for room {}: {}", roomId, dto);
  }

  @MessageMapping("/room.{roomId}/permission/remove")
  public void handlePermissionRemove(
      @DestinationVariable UUID roomId, @Validated @Payload PermissionRemoveRequestDto dto) {
    User user = userService.getCurrentUserEntity();
    roomService.removePermission(user, roomId, dto);
    log.debug("Removed permission for room {}: {}", roomId, dto);
  }

  @MessageMapping("/room.{roomId}/control/play")
  public void handleControlPlay(@DestinationVariable UUID roomId) {
    log.debug("Received control/play for room {}", roomId);
    User user = userService.getCurrentUserEntity();

    roomService.controlPlay(user, roomId);
  }

  @MessageMapping("/room.{roomId}/control/pause")
  public void handleControlPause(
      @DestinationVariable UUID roomId, @Payload(required = false) RoomControlPauseRequestDto dto) {
    log.debug("Received control/pause for room {}: {}", roomId, dto);
    User user = userService.getCurrentUserEntity();

    roomService.controlPause(user, roomId, dto);
  }

  @MessageMapping("/room.{roomId}/control/position")
  public void handleControlPosition(
      @DestinationVariable UUID roomId, @Validated @Payload RoomControlPositionRequestDto dto) {
    log.debug("Received control/position for room {}: {}", roomId, dto);
    User user = userService.getCurrentUserEntity();

    roomService.controlPosition(user, roomId, dto);
  }

  @MessageMapping("/room.{roomId}/control/config")
  public void handleControlPlaybackConfig(
      @DestinationVariable UUID roomId,
      @Validated @Payload RoomControlPlaybackConfigRequestDto dto) {
    log.debug("Received control/config for room {}: {}", roomId, dto);
    User user = userService.getCurrentUserEntity();

    roomService.controlPlaybackConfig(user, roomId, dto);
  }
}
