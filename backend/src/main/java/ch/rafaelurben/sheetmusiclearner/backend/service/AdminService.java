/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceMetadataDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RestorablePieceDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RestorableRoomDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RoomMetadataDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.UserDto;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import java.util.List;
import java.util.UUID;

public interface AdminService {

  List<UserDto> getAllUsers();

  List<PieceMetadataDto> getAllPieces();

  List<RoomMetadataDto> getAllRooms();

  List<RestorablePieceDto> getRestorablePieces();

  PieceMetadataDto restorePiece(User adminUser, UUID pieceId);

  List<RestorableRoomDto> getRestorableRooms();

  RoomMetadataDto restoreRoom(User adminUser, UUID roomId);
}
