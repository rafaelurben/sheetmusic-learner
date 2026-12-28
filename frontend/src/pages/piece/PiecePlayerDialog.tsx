import { type PieceDto } from "@/api/generated/openapi";
import Player from "@/components/player/Player.tsx";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/components/ui/dialog";
import { useMainStore } from "@/zustand/mainStore.ts";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface PlaybackState {
  playing: boolean;
  tempoMultiplier: number;
  lastPlayTimestamp: string | null;
  lastPlayBar: number | null;
  countIn: boolean;
}

interface PiecePlayerDialogProps {
  piece: PieceDto;
  onClosePlayer: () => void;
}

export default function PiecePlayerDialog({
  piece,
  onClosePlayer,
}: Readonly<PiecePlayerDialogProps>) {
  const { t } = useTranslation("piece");
  const globalCountIn = useMainStore((state) => state.countIn);
  const setGlobalCountIn = useMainStore((state) => state.setCountIn);

  const [playbackState, setPlaybackState] = useState<PlaybackState>({
    playing: false,
    tempoMultiplier: 1,
    lastPlayTimestamp: null,
    lastPlayBar: 1,
    countIn: globalCountIn,
  });

  const handlePlay = () => {
    setPlaybackState((currentState) => ({
      ...currentState,
      playing: true,
      lastPlayTimestamp: new Date(Date.now() + 1000).toISOString(),
      lastPlayBar: currentState.lastPlayBar ?? 1,
    }));
  };

  const handlePause = (bar?: number) => {
    setPlaybackState((currentState) => ({
      ...currentState,
      playing: false,
      lastPlayBar: bar ?? currentState.lastPlayBar,
    }));
  };

  const handleTempoMultiplierChange = (nextTempoMultiplier: number) => {
    if (playbackState.playing) {
      return;
    }

    setPlaybackState((currentState) => ({
      ...currentState,
      tempoMultiplier: nextTempoMultiplier,
    }));
  };

  const handleCountInChange = (countIn: boolean) => {
    if (playbackState.playing) {
      return;
    }

    setPlaybackState((currentState) => ({
      ...currentState,
      countIn: countIn,
    }));
    setGlobalCountIn(countIn);
  };

  const handleBarChange = (nextBar: number) => {
    setPlaybackState((currentState) => ({
      ...currentState,
      lastPlayTimestamp: new Date(Date.now() + 1000).toISOString(),
      lastPlayBar: nextBar,
    }));
  };

  return (
    <Dialog open={true} onOpenChange={onClosePlayer}>
      <DialogContent className="flex h-screen w-screen flex-col overflow-scroll p-4 max-w-[unset] sm:max-w-[unset]">
        <DialogHeader>
          <DialogTitle>
            {t("playerDialog.title", { title: piece.title })}
          </DialogTitle>
        </DialogHeader>
        <div className="flex min-h-0 min-w-0 flex-1">
          <Player
            piece={piece}
            playbackState={playbackState}
            showControls
            onPlay={handlePlay}
            onPause={handlePause}
            onTempoMultiplierChange={handleTempoMultiplierChange}
            onCountInChange={handleCountInChange}
            onBarChange={handleBarChange}
            allowFullScreen={false}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
