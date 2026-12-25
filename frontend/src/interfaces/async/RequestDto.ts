/*
 * (C) 2026. - Rafael Urben
 */

import type PermissionAddRequestDto from "@/interfaces/async/request/permission/PermissionAddRequestDto.ts";
import type { PermissionRemoveRequestDto } from "@/interfaces/async/request/permission/PermissionRemoveRequestDto.ts";
import type { PermissionUpdateRequestDto } from "@/interfaces/async/request/permission/PermissionUpdateRequestDto.ts";
import type PieceSectionAddRequestDto from "@/interfaces/async/request/piece/PieceSectionAddRequestDto.ts";
import type PieceScoreSheetRemoveRequestDto from "@/interfaces/async/request/piece/PieceScoreSheetRemoveRequestDto.ts";
import type PieceScoreSheetUpdateRequestDto from "@/interfaces/async/request/piece/PieceScoreSheetUpdateRequestDto.ts";
import type { PieceSectionRemoveRequestDto } from "@/interfaces/async/request/piece/PieceSectionRemoveRequestDto.ts";
import type PieceSectionUpdateRequestDto from "@/interfaces/async/request/piece/PieceSectionUpdateRequestDto.ts";
import type PieceUpdateRequestDto from "@/interfaces/async/request/piece/PieceUpdateRequestDto.ts";
import type RoomChangePieceRequestDto from "@/interfaces/async/request/room/RoomChangePieceRequestDto.ts";
import type RoomChatMessageRequestDto from "@/interfaces/async/request/room/RoomChatMessageRequestDto.ts";
import type RoomControlPauseRequestDto from "@/interfaces/async/request/room/RoomControlPauseRequestDto.ts";
import type RoomControlPositionRequestDto from "@/interfaces/async/request/room/RoomControlPositionRequestDto.ts";
import type RoomControlPlaybackConfigRequestDto from "@/interfaces/async/request/room/RoomControlPlaybackConfigRequestDto.ts";
import type RoomUpdateRequestDto from "@/interfaces/async/request/room/RoomUpdateRequestDto.ts";

export type RequestDto =
  | PieceUpdateRequestDto
  | PieceScoreSheetUpdateRequestDto
  | PieceScoreSheetRemoveRequestDto
  | PieceSectionAddRequestDto
  | PieceSectionUpdateRequestDto
  | PieceSectionRemoveRequestDto
  | PermissionAddRequestDto
  | PermissionUpdateRequestDto
  | PermissionRemoveRequestDto
  | RoomUpdateRequestDto
  | RoomChangePieceRequestDto
  | RoomControlPositionRequestDto
  | RoomControlPlaybackConfigRequestDto
  | RoomControlPauseRequestDto
  | RoomChatMessageRequestDto;
