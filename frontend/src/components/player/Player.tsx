/*
 * (C) 2026. - Rafael Urben
 */
import { Card, CardContent } from "@/shadcn/components/ui/card.tsx";
import { useEffect, useMemo, useState } from "react";
import type { PieceDto } from "@/api/generated/openapi";
import PlayerMetronome from "@/components/player/PlayerMetronome.tsx";
import PlayerSheetDisplay from "@/components/player/PlayerSheetDisplay.tsx";
import PlayerPlaybackControls from "@/components/player/PlayerPlaybackControls.tsx";
import PieceTimelineStrip from "@/pages/piece/structure/PieceTimelineStrip.tsx";
import { useMainStore } from "@/zustand/mainStore.ts";
import { useSorted } from "@/service/hooks.ts";
import { resolveSectionLookahead } from "@/service/metronomeUtils.ts";
import type { PlayerSectionState } from "@/interfaces/player/playerSectionState.ts";

import "./player.css";

interface PlayerProps {
  piece: PieceDto;
  playbackState: {
    playing: boolean;
    tempoMultiplier: number;
    countIn: boolean;
    lastPlayTimestamp?: string | null;
    lastPlayBar?: number | null;
  };
  showControls: boolean;
  allowFullScreen: boolean;
  onPlay: () => void;
  onPause: (bar?: number) => void;
  onTempoMultiplierChange: (nextTempoMultiplier: number) => void;
  onCountInChange: (nextCountIn: boolean) => void;
  onBarChange: (nextBar: number) => void;
}

export default function Player({
  piece,
  playbackState,
  showControls,
  allowFullScreen,
  onPlay,
  onPause,
  onTempoMultiplierChange,
  onCountInChange,
  onBarChange,
}: Readonly<PlayerProps>) {
  const [sectionStateOverride, setSectionStateOverride] =
    useState<PlayerSectionState | null>(null);
  const [activeBarOverride, setActiveBarOverride] = useState<number | null>(
    null,
  );
  const [isFullScreen, setIsFullScreen] = useState(false);
  const showTimeline = useMainStore((s) => s.showTimeline);
  const setActiveViewerMode = useMainStore((s) => s.setActiveViewerMode);

  useEffect(() => {
    setActiveViewerMode(showControls ? "control" : "readonly");
    return () => {
      setActiveViewerMode("none");
    };
  }, [setActiveViewerMode, showControls]);

  const effectiveSectionState = playbackState.playing
    ? sectionStateOverride
    : null;
  const effectiveActiveBar = playbackState.playing ? activeBarOverride : null;

  const sortedSections = useSorted(piece.structure.sections);
  const baseBar =
    playbackState.lastPlayBar && playbackState.lastPlayBar >= 1
      ? playbackState.lastPlayBar
      : 1;
  const currentBar = effectiveActiveBar ?? baseBar;

  const currentSection =
    effectiveSectionState !== null
      ? sortedSections.find(
          (section) =>
            section.position === effectiveSectionState.sectionPosition,
        )
      : sortedSections.find(
          (section) =>
            currentBar >= section.startBar && currentBar <= section.endBar,
        );

  const idleLookahead = useMemo(
    () => resolveSectionLookahead(piece.structure, currentBar),
    [piece.structure, currentBar],
  );

  const nextSectionId =
    effectiveSectionState !== null
      ? effectiveSectionState.nextSectionId
      : idleLookahead.nextSectionId;
  const willRepeat =
    effectiveSectionState !== null
      ? effectiveSectionState.willRepeat
      : idleLookahead.willRepeat;
  const willPauseAfter =
    effectiveSectionState !== null
      ? effectiveSectionState.willPauseAfter
      : idleLookahead.willPauseAfter;

  const handleManualPause = () => {
    onPause(currentBar);
  };

  const handleSectionChange = (nextSectionPosition: number) => {
    const targetSection = sortedSections.find(
      (section) => section.position === nextSectionPosition,
    );
    onBarChange(targetSection ? targetSection.startBar : 1);
  };

  const handleToggleFullscreen = () => {
    if (!allowFullScreen) return;

    if (isFullScreen) {
      setIsFullScreen(false);
      void document.exitFullscreen();
    } else {
      setIsFullScreen(true);
      void document.body.requestFullscreen();
    }
  };

  useEffect(() => {
    if (!allowFullScreen) return;

    const handleFullscreenChange = () => {
      setIsFullScreen(!!document.fullscreenElement);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [allowFullScreen]);

  return (
    <Card className="flex min-h-0 min-w-0 flex-1 flex-col py-3">
      <CardContent
        className={
          isFullScreen
            ? "flex min-w-0 flex-1 flex-col gap-4 px-3 fixed top-0 left-0 h-screen w-screen bg-background z-50 p-2"
            : "flex min-h-0 min-w-0 flex-1 flex-col gap-4 px-3"
        }
      >
        <PlayerSheetDisplay
          piece={piece}
          currentSectionId={currentSection?.id}
          nextSectionId={nextSectionId ?? undefined}
          willRepeat={willRepeat}
          willPauseAfter={willPauseAfter}
          sectionPlaybackState={effectiveSectionState}
        />

        <PlayerMetronome
          playing={playbackState.playing}
          lastPlayTimestamp={playbackState.lastPlayTimestamp}
          lastPlayBar={playbackState.lastPlayBar}
          tempoMultiplier={playbackState.tempoMultiplier}
          countIn={playbackState.countIn}
          structure={piece.structure}
          onSectionStateChange={setSectionStateOverride}
          onActiveBarChange={setActiveBarOverride}
          onPlaybackEnded={onPause}
        />

        <PlayerPlaybackControls
          sections={sortedSections}
          currentSection={currentSection}
          currentBar={currentBar}
          totalBars={piece.structure.totalBars}
          playing={playbackState.playing}
          readonly={!showControls}
          tempoMultiplier={playbackState.tempoMultiplier}
          countIn={playbackState.countIn}
          onPlay={onPlay}
          onPause={handleManualPause}
          onTempoMultiplierChange={onTempoMultiplierChange}
          onCountInChange={onCountInChange}
          onSectionChange={handleSectionChange}
          onBarChange={onBarChange}
          onFullscreenToggle={handleToggleFullscreen}
          isFullScreen={isFullScreen}
          allowFullScreen={allowFullScreen}
        />

        {showTimeline && (
          <PieceTimelineStrip
            pieceId={piece.id}
            structure={piece.structure}
            canEdit={false}
            activeBar={currentBar}
            activeSectionId={currentSection?.id}
            autoScrollActiveBar={playbackState.playing}
            onBarClick={showControls ? onBarChange : undefined}
            onSectionClick={showControls ? handleSectionChange : undefined}
          />
        )}
      </CardContent>
    </Card>
  );
}
