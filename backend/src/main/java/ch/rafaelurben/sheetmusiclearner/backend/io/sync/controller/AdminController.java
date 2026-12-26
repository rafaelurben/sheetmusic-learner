/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.sync.controller;

import ch.rafaelurben.sheetmusiclearner.backend.api.controller.AdminApi;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceMetadataDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RestorablePieceDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RestorableRoomDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RoomMetadataDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.UserDto;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.service.AdminService;
import ch.rafaelurben.sheetmusiclearner.backend.service.UserService;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminController implements AdminApi {

  private final AdminService adminService;
  private final UserService userService;

  @Override
  public List<UserDto> adminGetUsers() {
    userService.getCurrentUserEntity();
    return adminService.getAllUsers();
  }

  @Override
  public List<PieceMetadataDto> adminGetPieces() {
    userService.getCurrentUserEntity();
    return adminService.getAllPieces();
  }

  @Override
  public List<RestorablePieceDto> adminGetRestorablePieces() {
    userService.getCurrentUserEntity();
    return adminService.getRestorablePieces();
  }

  @Override
  public PieceMetadataDto adminRestorePiece(UUID id) {
    User adminUser = userService.getCurrentUserEntity();
    return adminService.restorePiece(adminUser, id);
  }

  @Override
  public List<RoomMetadataDto> adminGetRooms() {
    userService.getCurrentUserEntity();
    return adminService.getAllRooms();
  }

  @Override
  public List<RestorableRoomDto> adminGetRestorableRooms() {
    userService.getCurrentUserEntity();
    return adminService.getRestorableRooms();
  }

  @Override
  public RoomMetadataDto adminRestoreRoom(UUID id) {
    User adminUser = userService.getCurrentUserEntity();
    return adminService.restoreRoom(adminUser, id);
  }
}
