/*
 * (C) 2026. - Rafael Urben
 */
import type PermissionAddRequestDto from "@/interfaces/async/request/permission/PermissionAddRequestDto.ts";
import type { PermissionRemoveRequestDto } from "@/interfaces/async/request/permission/PermissionRemoveRequestDto.ts";
import type { PermissionUpdateRequestDto } from "@/interfaces/async/request/permission/PermissionUpdateRequestDto.ts";
import type PieceScoreSheetRemoveRequestDto from "@/interfaces/async/request/piece/PieceScoreSheetRemoveRequestDto.ts";
import type PieceScoreSheetUpdateRequestDto from "@/interfaces/async/request/piece/PieceScoreSheetUpdateRequestDto.ts";
import type PieceSectionAddRequestDto from "@/interfaces/async/request/piece/PieceSectionAddRequestDto.ts";
import type { PieceSectionRemoveRequestDto } from "@/interfaces/async/request/piece/PieceSectionRemoveRequestDto.ts";
import type PieceSectionUpdateRequestDto from "@/interfaces/async/request/piece/PieceSectionUpdateRequestDto.ts";
import type PieceUpdateRequestDto from "@/interfaces/async/request/piece/PieceUpdateRequestDto.ts";
import type RoomChangePieceRequestDto from "@/interfaces/async/request/room/RoomChangePieceRequestDto.ts";
import type RoomChatMessageRequestDto from "@/interfaces/async/request/room/RoomChatMessageRequestDto.ts";
import type RoomControlPauseRequestDto from "@/interfaces/async/request/room/RoomControlPauseRequestDto.ts";
import type RoomControlPlaybackConfigRequestDto from "@/interfaces/async/request/room/RoomControlPlaybackConfigRequestDto.ts";
import type RoomControlPositionRequestDto from "@/interfaces/async/request/room/RoomControlPositionRequestDto.ts";
import type RoomUpdateRequestDto from "@/interfaces/async/request/room/RoomUpdateRequestDto.ts";
import { stompService } from "@/service/stompService.ts";

export type PermissibleResourceType = "piece" | "room";

export const stompPublishingService = {
  pieceUpdate(pieceId: string, request: PieceUpdateRequestDto) {
    stompService.publish(`/app/piece.${pieceId}/update`, request);
  },
  pieceScoreSheetUpdate(
    pieceId: string,
    request: PieceScoreSheetUpdateRequestDto,
  ) {
    stompService.publish(`/app/piece.${pieceId}/score-sheet/update`, request);
  },
  pieceScoreSheetDelete(
    pieceId: string,
    request: PieceScoreSheetRemoveRequestDto,
  ) {
    stompService.publish(`/app/piece.${pieceId}/score-sheet/delete`, request);
  },
  pieceSectionAdd(pieceId: string, request: PieceSectionAddRequestDto) {
    stompService.publish(`/app/piece.${pieceId}/section/add`, request);
  },
  pieceSectionUpdate(pieceId: string, request: PieceSectionUpdateRequestDto) {
    stompService.publish(`/app/piece.${pieceId}/section/update`, request);
  },
  pieceSectionRemove(pieceId: string, request: PieceSectionRemoveRequestDto) {
    stompService.publish(`/app/piece.${pieceId}/section/remove`, request);
  },
  permissionAdd(
    resourceType: PermissibleResourceType,
    resourceId: string,
    request: PermissionAddRequestDto,
  ) {
    stompService.publish(
      `/app/${resourceType}.${resourceId}/permission/add`,
      request,
    );
  },
  permissionUpdate(
    resourceType: PermissibleResourceType,
    resourceId: string,
    request: PermissionUpdateRequestDto,
  ) {
    stompService.publish(
      `/app/${resourceType}.${resourceId}/permission/update`,
      request,
    );
  },
  permissionRemove(
    resourceType: PermissibleResourceType,
    resourceId: string,
    request: PermissionRemoveRequestDto,
  ) {
    stompService.publish(
      `/app/${resourceType}.${resourceId}/permission/remove`,
      request,
    );
  },
  roomUpdate(roomId: string, request: RoomUpdateRequestDto) {
    stompService.publish(`/app/room.${roomId}/update`, request);
  },
  roomChangePiece(roomId: string, request: RoomChangePieceRequestDto) {
    stompService.publish(`/app/room.${roomId}/change-piece`, request);
  },
  roomControlPlay(roomId: string) {
    stompService.publish(`/app/room.${roomId}/control/play`);
  },
  roomControlPause(roomId: string, request?: RoomControlPauseRequestDto) {
    stompService.publish(`/app/room.${roomId}/control/pause`, request);
  },
  roomControlPosition(roomId: string, request: RoomControlPositionRequestDto) {
    stompService.publish(`/app/room.${roomId}/control/position`, request);
  },
  roomControlPlaybackConfig(
    roomId: string,
    request: RoomControlPlaybackConfigRequestDto,
  ) {
    stompService.publish(`/app/room.${roomId}/control/config`, request);
  },
  roomChat(roomId: string, request: RoomChatMessageRequestDto) {
    stompService.publish(`/app/room.${roomId}/chat`, request);
  },
} as const;
