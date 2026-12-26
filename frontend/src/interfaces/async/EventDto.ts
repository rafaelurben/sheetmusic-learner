/*
 * (C) 2026. - Rafael Urben
 */

import type PieceMetadataUpdatedPayload from "@/interfaces/async/payload/general/PieceMetadataUpdatedPayload.ts";
import type PieceNowAvailablePayload from "@/interfaces/async/payload/general/PieceNowAvailablePayload.ts";
import type PieceNowUnavailablePayload from "@/interfaces/async/payload/general/PieceNowUnavailablePayload.ts";
import type RoomMetadataUpdatedPayload from "@/interfaces/async/payload/general/RoomMetadataUpdatedPayload.ts";
import type RoomNowAvailablePayload from "@/interfaces/async/payload/general/RoomNowAvailablePayload.ts";
import type RoomNowUnavailablePayload from "@/interfaces/async/payload/general/RoomNowUnavailablePayload.ts";
import type PermissionAddedPayload from "@/interfaces/async/payload/permission/PermissionAddedPayload.ts";
import type PermissionRemovedPayload from "@/interfaces/async/payload/permission/PermissionRemovedPayload.ts";
import type PermissionUpdatedPayload from "@/interfaces/async/payload/permission/PermissionUpdatedPayload.ts";
import type MetadataUpdatedPayload from "@/interfaces/async/payload/piece/MetadataUpdatedPayload.ts";
import type SectionAddedPayload from "@/interfaces/async/payload/piece/SectionAddedPayload.ts";
import type SectionRemovedPayload from "@/interfaces/async/payload/piece/SectionRemovedPayload.ts";
import type SectionUpdatedPayload from "@/interfaces/async/payload/piece/SectionUpdatedPayload.ts";
import type ScoreSheetAddedPayload from "@/interfaces/async/payload/piece/ScoreSheetAddedPayload.ts";
import type ScoreSheetRemovedPayload from "@/interfaces/async/payload/piece/ScoreSheetRemovedPayload.ts";
import type ScoreSheetUpdatedPayload from "@/interfaces/async/payload/piece/ScoreSheetUpdatedPayload.ts";
import type ChatMessagePayload from "@/interfaces/async/payload/room/ChatMessagePayload.ts";
import type RoomMetadataChangedPayload from "@/interfaces/async/payload/room/MetadataUpdatedPayload.ts";
import type PieceChangedPayload from "@/interfaces/async/payload/room/PieceChangedPayload.ts";
import type PlaybackStateChangedPayload from "@/interfaces/async/payload/room/PlaybackStateChangedPayload.ts";
import type UserJoinedPayload from "@/interfaces/async/payload/room/UserJoinedPayload.ts";
import type UserLeftPayload from "@/interfaces/async/payload/room/UserLeftPayload.ts";
import type ErrorPayload from "@/interfaces/async/payload/user/ErrorPayload.ts";
import type PieceUserPermissionUpdatedPayload from "@/interfaces/async/payload/user/PieceUserPermissionUpdatedPayload.ts";
import type RoomUserPermissionUpdatedPayload from "@/interfaces/async/payload/user/RoomUserPermissionUpdatedPayload.ts";
import type PieceHistoryRevertedPayload from "./payload/piece/PieceHistoryRevertedPayload";

export type PermissionEventDto =
  | {
      type: "permission-added";
      payload: PermissionAddedPayload;
    }
  | {
      type: "permission-updated";
      payload: PermissionUpdatedPayload;
    }
  | {
      type: "permission-removed";
      payload: PermissionRemovedPayload;
    };

export type GeneralEventDto =
  | {
      type: "piece-now-available";
      payload: PieceNowAvailablePayload;
    }
  | {
      type: "piece-metadata-updated";
      payload: PieceMetadataUpdatedPayload;
    }
  | {
      type: "piece-now-unavailable";
      payload: PieceNowUnavailablePayload;
    }
  | {
      type: "room-now-available";
      payload: RoomNowAvailablePayload;
    }
  | {
      type: "room-metadata-updated";
      payload: RoomMetadataUpdatedPayload;
    }
  | {
      type: "room-now-unavailable";
      payload: RoomNowUnavailablePayload;
    };

export type PieceEventDto =
  | PermissionEventDto
  | {
      type: "metadata-updated";
      payload: MetadataUpdatedPayload;
    }
  | {
      type: "section-added";
      payload: SectionAddedPayload;
    }
  | {
      type: "section-updated";
      payload: SectionUpdatedPayload;
    }
  | {
      type: "section-removed";
      payload: SectionRemovedPayload;
    }
  | {
      type: "score-sheet-added";
      payload: ScoreSheetAddedPayload;
    }
  | {
      type: "score-sheet-updated";
      payload: ScoreSheetUpdatedPayload;
    }
  | {
      type: "score-sheet-removed";
      payload: ScoreSheetRemovedPayload;
    }
  | {
      type: "piece-history-reverted";
      payload: PieceHistoryRevertedPayload;
    }
  | {
      type: "piece-deleted";
    };

export type RoomEventDto =
  | PermissionEventDto
  | {
      type: "metadata-updated";
      payload: RoomMetadataChangedPayload;
    }
  | {
      type: "piece-changed";
      payload: PieceChangedPayload;
    }
  | {
      type: "user-joined";
      payload: UserJoinedPayload;
    }
  | {
      type: "user-left";
      payload: UserLeftPayload;
    }
  | {
      type: "playback-state-changed";
      payload: PlaybackStateChangedPayload;
    }
  | {
      type: "chat-message";
      payload: ChatMessagePayload;
    }
  | {
      type: "room-deleted";
    };

export type UserPermissionEventDto =
  | {
      type: "piece-user-permission-updated";
      payload: PieceUserPermissionUpdatedPayload;
    }
  | {
      type: "room-user-permission-updated";
      payload: RoomUserPermissionUpdatedPayload;
    };

export type UserEventDto =
  | {
      type: "error";
      payload: ErrorPayload;
    }
  | UserPermissionEventDto
  | GeneralEventDto;

export type EventDto =
  GeneralEventDto | PieceEventDto | RoomEventDto | UserEventDto;
