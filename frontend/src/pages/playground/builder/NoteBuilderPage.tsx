/*
 * (C) 2026. - Rafael Urben
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Switch } from "@/shadcn/components/ui/switch.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import PieceStructureInspector from "@/pages/piece/structure/PieceStructureInspector.tsx";
import PieceTimelineStrip from "@/pages/piece/structure/PieceTimelineStrip.tsx";
import type { TimelineSelection } from "@/pages/piece/structure/timelineSelection.ts";
import type { PieceStructureCommandRequestDto } from "@/interfaces/async/request/piece/PieceStructureCommandRequestDto.ts";
import { getMeterAtBar } from "@/service/metronomeUtils.ts";
import { usePageTitle } from "@/zustand/pageTitleStore.ts";
import { toast } from "sonner";
import {
  DrumIcon,
  EraserIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  SquareIcon,
  Volume2Icon,
} from "lucide-react";
import {
  createBlankPlaygroundState,
  createDefaultPlaygroundState,
} from "./defaultScore.ts";
import {
  applyLocalStructureCommand,
  type PlaygroundScoreState,
} from "./localStructureReducer.ts";
import {
  deleteEventInBar,
  findNextCountedNote,
  placeEventInBar,
  updateEventInBar,
  type UpdateEventPatch,
} from "./scoreUtils.ts";
import type { Fraction } from "./fraction.ts";
import type { BaseDuration, Hand } from "./types.ts";
import NotePaletteToolbar, {
  type BarsPerLineOption,
  type EntryMode,
} from "./NotePaletteToolbar.tsx";
import ZuendstoffScoreCanvas from "./ZuendstoffScoreCanvas.tsx";
import { drumSynthEngine } from "./drumSynthService.ts";

const PLAYGROUND_PIECE_ID = "playground-builder";

export default function NoteBuilderPage() {
  const { t } = useTranslation(["playground", "common"]);
  usePageTitle(t("playground:builder.title"));

  const [state, setState] = useState<PlaygroundScoreState>(() =>
    createDefaultPlaygroundState(),
  );
  const [timelineSelection, setTimelineSelection] =
    useState<TimelineSelection | null>(null);

  // Entry palette state
  const [entryMode, setEntryMode] = useState<EntryMode>("note");
  const [selectedDuration, setSelectedDuration] = useState<BaseDuration>(8);
  const [dotted, setDotted] = useState(false);
  const [defaultHand, setDefaultHand] = useState<Hand>("right");
  const [gridSubdivision, setGridSubdivision] = useState<BaseDuration>(16);
  const [showGridlines, setShowGridlines] = useState(true);
  const [barsPerLine, setBarsPerLine] = useState<BarsPerLineOption>("4");

  // Selected event on canvas
  const [selectedEventRef, setSelectedEventRef] = useState<{
    barNumber: number;
    eventId: string;
  } | null>(null);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [enableMetronome, setEnableMetronome] = useState(true);
  const [enableDrums, setEnableDrums] = useState(true);
  const [countIn, setCountIn] = useState(false);
  const [activeBar, setActiveBar] = useState<number | null>(null);
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const stopPlaybackRef = useRef<(() => void) | null>(null);

  const stopPlayback = useCallback(() => {
    stopPlaybackRef.current?.();
    stopPlaybackRef.current = null;
    setIsPlaying(false);
    setActiveBar(null);
    setActiveEventId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopPlaybackRef.current?.();
    };
  }, []);

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    setIsPlaying(true);
    stopPlaybackRef.current = drumSynthEngine.startPlayback(
      state.structure,
      state.bars,
      {
        startBar: 1,
        tempoMultiplier: 1,
        countIn,
        enableMetronome,
        enableDrums,
        onProgress: (bar, evId) => {
          setActiveBar(bar);
          setActiveEventId(evId);
        },
        onComplete: () => {
          stopPlaybackRef.current = null;
          setIsPlaying(false);
          setActiveBar(null);
          setActiveEventId(null);
        },
      },
    );
  };

  const handleStructureCommand = useCallback(
    (command: PieceStructureCommandRequestDto) => {
      stopPlayback();
      setState((prev) => applyLocalStructureCommand(prev, command));
    },
    [stopPlayback],
  );

  const handleAddBar = () => {
    handleStructureCommand({
      expectedVersion: state.structure.version,
      commandType: "INSERT_BARS",
      atBar: state.structure.totalBars + 1,
      count: 1,
    });
  };

  const handlePlaceAtGrid = useCallback(
    (barNumber: number, offset: Fraction, hand: Hand) => {
      stopPlayback();
      setState((prev) => {
        const meter = getMeterAtBar(barNumber, prev.structure.meterChanges);
        const targetBar = prev.bars.find((b) => b.barNumber === barNumber);
        if (!targetBar) return prev;

        const res = placeEventInBar(
          targetBar,
          meter.numerator,
          meter.denominator,
          offset,
          {
            type: entryMode,
            duration: selectedDuration,
            dotted,
            hand: entryMode === "note" ? hand : undefined,
          },
        );

        if (!res.ok) {
          toast.error(
            res.reason === "overflow"
              ? t("playground:builder.errors.barOverflow")
              : t("playground:builder.errors.invalidGap"),
          );
          return prev;
        }

        if (entryMode === "note" && enableDrums) {
          drumSynthEngine.playPreviewHit(hand);
        }

        setSelectedEventRef({ barNumber, eventId: res.insertedEventId });

        return {
          ...prev,
          bars: prev.bars.map((b) => (b.barNumber === barNumber ? res.bar : b)),
        };
      });
    },
    [dotted, enableDrums, entryMode, selectedDuration, stopPlayback, t],
  );

  const selectedEventInfo = useMemo(() => {
    if (!selectedEventRef) return null;
    const bar = state.bars.find(
      (b) => b.barNumber === selectedEventRef.barNumber,
    );
    if (!bar) return null;
    const idx = bar.events.findIndex((e) => e.id === selectedEventRef.eventId);
    if (idx < 0) return null;
    const event = bar.events[idx];
    const canHaveCountedRuf =
      event.type === "note" &&
      findNextCountedNote(state.bars, bar.barNumber, idx) !== null;
    return {
      barNumber: bar.barNumber,
      event,
      canHaveCountedRuf,
    };
  }, [selectedEventRef, state.bars]);

  const handleUpdateSelectedEvent = useCallback(
    (patch: UpdateEventPatch) => {
      if (!selectedEventRef) return;
      stopPlayback();
      setState((prev) => {
        const meter = getMeterAtBar(
          selectedEventRef.barNumber,
          prev.structure.meterChanges,
        );
        const targetBar = prev.bars.find(
          (b) => b.barNumber === selectedEventRef.barNumber,
        );
        if (!targetBar) return prev;

        const res = updateEventInBar(
          targetBar,
          meter.numerator,
          meter.denominator,
          selectedEventRef.eventId,
          patch,
        );

        if (!res.ok) {
          toast.error(
            res.reason === "overflow"
              ? t("playground:builder.errors.barOverflow")
              : t("playground:builder.errors.invalidGap"),
          );
          return prev;
        }

        return {
          ...prev,
          bars: prev.bars.map((b) =>
            b.barNumber === selectedEventRef.barNumber ? res.bar : b,
          ),
        };
      });
    },
    [selectedEventRef, stopPlayback, t],
  );

  const handleDeleteSelectedEvent = useCallback(() => {
    if (!selectedEventRef) return;
    stopPlayback();
    setState((prev) => ({
      ...prev,
      bars: prev.bars.map((b) =>
        b.barNumber === selectedEventRef.barNumber
          ? deleteEventInBar(b, selectedEventRef.eventId)
          : b,
      ),
    }));
    setSelectedEventRef(null);
  }, [selectedEventRef, stopPlayback]);

  const handleResetExample = () => {
    stopPlayback();
    setSelectedEventRef(null);
    setTimelineSelection(null);
    setState(createDefaultPlaygroundState());
  };

  const handleClearScore = () => {
    stopPlayback();
    setSelectedEventRef(null);
    setTimelineSelection(null);
    setState(createBlankPlaygroundState(4, 2, 4, 100));
  };

  return (
    <div className="flex w-full min-w-0 lg:h-[calc(100svh-5.5rem)] lg:overflow-hidden">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 p-2 pt-0">
        {/* Header & Playback Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold sm:text-2xl">
              {t("playground:builder.title")}
            </h1>
            <Badge variant="secondary">{t("playground:beta")}</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={isPlaying ? "destructive" : "default"}
              className="gap-1.5"
              onClick={handleTogglePlay}
            >
              {isPlaying ? (
                <>
                  <SquareIcon className="size-3.5" />
                  {t("playground:builder.playback.stop")}
                </>
              ) : (
                <>
                  <PlayIcon className="size-3.5" />
                  {t("playground:builder.playback.play")}
                </>
              )}
            </Button>

            <div className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1">
              <DrumIcon className="size-3.5 text-muted-foreground" />
              <Label
                htmlFor="builder-enable-drums"
                className="text-xs text-muted-foreground"
              >
                {t("playground:builder.playback.drums")}
              </Label>
              <Switch
                id="builder-enable-drums"
                checked={enableDrums}
                onCheckedChange={setEnableDrums}
              />
            </div>

            <div className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1">
              <Volume2Icon className="size-3.5 text-muted-foreground" />
              <Label
                htmlFor="builder-enable-metronome"
                className="text-xs text-muted-foreground"
              >
                {t("playground:builder.playback.metronome")}
              </Label>
              <Switch
                id="builder-enable-metronome"
                checked={enableMetronome}
                onCheckedChange={setEnableMetronome}
              />
            </div>

            <div className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1">
              <Label
                htmlFor="builder-count-in"
                className="text-xs text-muted-foreground"
              >
                {t("playground:builder.playback.countIn")}
              </Label>
              <Switch
                id="builder-count-in"
                checked={countIn}
                onCheckedChange={setCountIn}
              />
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={handleAddBar}
            >
              <PlusIcon className="size-3.5" />
              {t("playground:builder.actions.addBar")}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={handleResetExample}
            >
              <RotateCcwIcon className="size-3.5" />
              {t("playground:builder.actions.loadExample")}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={handleClearScore}
            >
              <EraserIcon className="size-3.5" />
              {t("common:actions.clear")}
            </Button>
          </div>
        </div>

        {/* Main area: Builder + Structure Inspector */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 lg:flex-row">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
            <NotePaletteToolbar
              entryMode={entryMode}
              onEntryModeChange={setEntryMode}
              selectedDuration={selectedDuration}
              onDurationChange={setSelectedDuration}
              dotted={dotted}
              onDottedChange={setDotted}
              defaultHand={defaultHand}
              onDefaultHandChange={setDefaultHand}
              gridSubdivision={gridSubdivision}
              onGridSubdivisionChange={setGridSubdivision}
              showGridlines={showGridlines}
              onShowGridlinesChange={setShowGridlines}
              barsPerLine={barsPerLine}
              onBarsPerLineChange={setBarsPerLine}
              selectedEvent={selectedEventInfo}
              onUpdateSelectedEvent={handleUpdateSelectedEvent}
              onDeleteSelectedEvent={handleDeleteSelectedEvent}
              onClearSelectedEvent={() => {
                setSelectedEventRef(null);
              }}
            />

            <ZuendstoffScoreCanvas
              structure={state.structure}
              bars={state.bars}
              entryMode={entryMode}
              selectedDuration={selectedDuration}
              dotted={dotted}
              gridSubdivision={gridSubdivision}
              showGridlines={showGridlines}
              barsPerLine={barsPerLine}
              selectedEventId={selectedEventRef?.eventId ?? null}
              activeBar={activeBar}
              activeEventId={activeEventId}
              onSelectEvent={(barNumber, eventId) => {
                setSelectedEventRef(eventId ? { barNumber, eventId } : null);
              }}
              onPlaceAtGrid={handlePlaceAtGrid}
            />
          </div>

          <div className="flex min-h-0 w-full shrink-0 flex-col gap-3 lg:w-md">
            <PieceStructureInspector
              pieceId={PLAYGROUND_PIECE_ID}
              structure={state.structure}
              canEdit={true}
              showSectionsTab={false}
              defaultEditMode={true}
              selectedElement={timelineSelection}
              onSelectElement={setTimelineSelection}
              onClearSelection={() => {
                setTimelineSelection(null);
              }}
              onCommand={handleStructureCommand}
            />
          </div>
        </div>

        {/* Bottom Timeline Strip */}
        <PieceTimelineStrip
          pieceId={PLAYGROUND_PIECE_ID}
          structure={state.structure}
          canEdit={true}
          activeBar={activeBar}
          autoScrollActiveBar={isPlaying}
          selectedElement={timelineSelection}
          onSelectElement={setTimelineSelection}
          onCommand={handleStructureCommand}
        />
      </div>
    </div>
  );
}
