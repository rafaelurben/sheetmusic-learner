/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.mapper;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RoomCreateRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RoomDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.RoomMetadataDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.UserDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.RoomUpdateRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.model.Room;
import ch.rafaelurben.sheetmusiclearner.backend.model.RoomUser;
import java.util.List;
import org.mapstruct.*;

@Mapper(
    componentModel = MappingConstants.ComponentModel.SPRING,
    nullValueMappingStrategy = NullValueMappingStrategy.RETURN_DEFAULT,
    unmappedTargetPolicy = ReportingPolicy.IGNORE,
    uses = {HelperMapper.class, PermissionMapper.class})
public interface RoomMapper {

  @Mapping(source = "piece.id", target = "pieceId")
  RoomDto toDto(Room room);

  @Mapping(source = "piece.id", target = "pieceId")
  @Mapping(target = "userPermissionType", ignore = true)
  RoomMetadataDto toMetadataDto(Room room);

  default RoomMetadataDto toMetadataDto(Room room, PermissionType userPermissionType) {
    RoomMetadataDto dto = toMetadataDto(room);
    dto.setUserPermissionType(userPermissionType);
    return dto;
  }

  List<RoomMetadataDto> toMetadataDtoList(List<Room> rooms);

  Room toEntityFromCreateRequest(RoomCreateRequestDto createRequestDto);

  void updateEntityFromUpdateRequest(
      @MappingTarget Room room, RoomUpdateRequestDto updateRequestDto);

  @Mapping(source = "user", target = ".")
  UserDto roomUserToUserDto(RoomUser roomUser);
}
