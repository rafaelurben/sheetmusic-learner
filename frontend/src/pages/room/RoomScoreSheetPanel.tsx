/*
 * (C) 2026. - Rafael Urben
 */
import { useCallback } from "react";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import type { PieceDto, RoomDto } from "@/api/generated/openapi";
import Player from "@/components/player/Player.tsx";

interface RoomScoreSheetPanelProps {
  room: RoomDto;
  piece: PieceDto;
  canEditRoom: boolean;
}

export default function RoomScoreSheetPanel({
  room,
  piece,
  canEditRoom,
}: Readonly<RoomScoreSheetPanelProps>) {
  const publishBarPosition = useCallback(
    (nextBar: number) => {
      if (!canEditRoom) {
        return;
      }

      stompPublishingService.roomControlPosition(room.id, {
        bar: nextBar,
      });
    },
    [canEditRoom, room.id],
  );

  const publishPlaybackConfig = useCallback(
    (nextTempoMultiplier: number) => {
      if (!canEditRoom || room.playing) {
        return;
      }

      stompPublishingService.roomControlPlaybackConfig(room.id, {
        tempoMultiplier: nextTempoMultiplier,
      });
    },
    [canEditRoom, room.id, room.playing],
  );

  const publishCountIn = useCallback(
    (nextCountIn: boolean) => {
      if (!canEditRoom || room.playing) {
        return;
      }

      stompPublishingService.roomControlPlaybackConfig(room.id, {
        countIn: nextCountIn,
      });
    },
    [canEditRoom, room.id, room.playing],
  );

  const publishPlay = useCallback(() => {
    if (!canEditRoom) {
      return;
    }

    stompPublishingService.roomControlPlay(room.id);
  }, [room.id, canEditRoom]);

  const publishPause = useCallback(
    (bar?: number) => {
      if (!canEditRoom) {
        return;
      }

      stompPublishingService.roomControlPause(room.id, {
        bar: bar ?? undefined,
      });
    },
    [room.id, canEditRoom],
  );

  return (
    <Player
      piece={piece}
      playbackState={{
        playing: room.playing ?? false,
        tempoMultiplier: room.tempoMultiplier,
        countIn: room.countIn,
        lastPlayTimestamp: room.lastPlayTimestamp,
        lastPlayBar: room.lastPlayBar,
      }}
      showControls={canEditRoom}
      allowFullScreen={true}
      onPlay={publishPlay}
      onPause={publishPause}
      onTempoMultiplierChange={publishPlaybackConfig}
      onCountInChange={publishCountIn}
      onBarChange={publishBarPosition}
    />
  );
}
