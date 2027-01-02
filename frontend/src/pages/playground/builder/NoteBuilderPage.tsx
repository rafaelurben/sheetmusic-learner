/*
 * (C) 2026. - Rafael Urben
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import { Button } from "@/shadcn/components/ui/button.tsx";
import PieceStructureInspector from "@/pages/piece/structure/PieceStructureInspector.tsx";
import PieceTimelineStrip from "@/pages/piece/structure/PieceTimelineStrip.tsx";
import type { TimelineSelection } from "@/pages/piece/structure/timelineSelection.ts";
import type { PieceStructureCommandRequestDto } from "@/interfaces/async/request/piece/PieceStructureCommandRequestDto.ts";
import { getMeterAtBar } from "@/service/metronomeUtils.ts";
import { usePageTitle } from "@/zustand/pageTitleStore.ts";
import { toast } from "sonner";
import {
  BracesIcon,
  EraserIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  SettingsIcon,
  SquareIcon,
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
  deleteTupletInBar,
  getPositionedBarItems,
  placeEventInBar,
  placeEventInsideTuplet,
  placeTupletInBar,
  updateEventInBar,
  type NewEventInput,
  type UpdateEventPatch,
} from "./scoreUtils.ts";
import type { Fraction } from "./fraction.ts";
import { BASE_DURATIONS, type BaseDuration, type Hand } from "./types.ts";
import NotePaletteToolbar, {
  type BarsPerLineOption,
  type DrawBrush,
  type ToolMode,
} from "./NotePaletteToolbar.tsx";
import ZuendstoffScoreCanvas from "./ZuendstoffScoreCanvas.tsx";
import BuilderSettingsDialog from "./BuilderSettingsDialog.tsx";
import BuilderJsonDialog from "./BuilderJsonDialog.tsx";
import { drumSynthEngine } from "./drumSynthService.ts";
import { useKeyboardShortcuts } from "@/service/shortcuts/useKeyboardShortcuts.ts";

const PLAYGROUND_PIECE_ID = "playground-builder";

export default function NoteBuilderPage() {
  const { t } = useTranslation(["playground", "common"]);
  usePageTitle(t("playground:builder.title"));

  const [state, setState] = useState<PlaygroundScoreState>(() =>
    createDefaultPlaygroundState(),
  );
  const [timelineSelection, setTimelineSelection] =
    useState<TimelineSelection | null>(null);

  // Tool mode & Draw brush state (strictly separated from selection)
  const [toolMode, setToolMode] = useState<ToolMode>("draw");
  const [brush, setBrush] = useState<DrawBrush>({
    entryMode: "note",
    duration: 8,
    dotted: false,
    tuplet: null,
    vorschlag: "none",
    auftaktRufCount: 5,
    nachschlag: "none",
    gebundenerRufCount: 7,
  });
  const [gridSubdivision, setGridSubdivision] = useState<BaseDuration>(16);
  const [showGridlines, setShowGridlines] = useState(true);
  const [barsPerLine, setBarsPerLine] = useState<BarsPerLineOption>("4");

  // Selected event on canvas
  const [selectedEventRef, setSelectedEventRef] = useState<{
    barNumber: number;
    eventId: string;
  } | null>(null);

  const handleBrushChange = useCallback((patch: Partial<DrawBrush>) => {
    setBrush((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToolModeChange = useCallback((nextMode: ToolMode) => {
    setToolMode(nextMode);
    if (nextMode === "draw") {
      setSelectedEventRef(null);
    }
  }, []);

  // Playback & settings state
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isJsonOpen, setIsJsonOpen] = useState(false);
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

  const buildBrushEventInput = useCallback(
    (hand: Hand): NewEventInput => {
      const isNote = brush.entryMode === "note";
      const oppHand: Hand = hand === "right" ? "left" : "right";
      const rufStartHand: Hand =
        (brush.auftaktRufCount - 1) % 4 === 2 ? oppHand : hand;

      return {
        type: brush.entryMode,
        duration: brush.duration,
        dotted: brush.dotted,
        hand: isNote ? hand : undefined,
        ornament:
          isNote &&
          (brush.vorschlag === "schlepp" || brush.vorschlag === "double")
            ? { kind: brush.vorschlag }
            : undefined,
        ghostBefore:
          isNote && brush.vorschlag === "single"
            ? { kind: "vorschlag", hand: oppHand }
            : isNote && brush.vorschlag === "double-before"
              ? { kind: "double-before", hand: oppHand }
              : undefined,
        uncountedRufBefore:
          isNote && brush.vorschlag === "auftakt-ruf"
            ? {
                startHand: rufStartHand,
                strokeCount: brush.auftaktRufCount,
                tremoloSlashes: brush.auftaktRufCount <= 7 ? 2 : 3,
              }
            : undefined,
        ghostAfter:
          isNote && brush.nachschlag === "single"
            ? { kind: "nachschlag", hand }
            : isNote && brush.nachschlag === "double-after"
              ? { kind: "double-after-opposing", hand: oppHand }
              : isNote && brush.nachschlag === "double-between"
                ? { kind: "double-between", hand: oppHand }
                : undefined,
        countedRufToNext:
          isNote && brush.nachschlag === "gebundener-ruf"
            ? {
                strokeCount: brush.gebundenerRufCount,
                tremoloSlashes: brush.gebundenerRufCount <= 7 ? 2 : 3,
              }
            : undefined,
      };
    },
    [brush],
  );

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
          buildBrushEventInput(hand),
        );

        if (!res.ok) {
          toast.error(
            res.reason === "overflow"
              ? t("playground:builder.errors.barOverflow")
              : t("playground:builder.errors.invalidGap"),
          );
          return prev;
        }

        if (brush.entryMode === "note" && enableDrums) {
          drumSynthEngine.playPreviewHit(hand);
        }

        return {
          ...prev,
          bars: prev.bars.map((b) => (b.barNumber === barNumber ? res.bar : b)),
        };
      });
    },
    [brush.entryMode, buildBrushEventInput, enableDrums, stopPlayback, t],
  );

  const handlePlaceTuplet = useCallback(
    (barNumber: number, offset: Fraction, hand: Hand) => {
      if (brush.tuplet === null) return;
      const actual = brush.tuplet;
      stopPlayback();
      setState((prev) => {
        const meter = getMeterAtBar(barNumber, prev.structure.meterChanges);
        const targetBar = prev.bars.find((b) => b.barNumber === barNumber);
        if (!targetBar) return prev;

        const input = buildBrushEventInput(hand);
        const res = placeTupletInBar(
          targetBar,
          meter.numerator,
          meter.denominator,
          offset,
          actual,
          brush.duration,
          {
            type: input.type,
            hand: input.hand,
            ornament: input.ornament,
            ghostBefore: input.ghostBefore,
            ghostAfter: input.ghostAfter,
            uncountedRufBefore: input.uncountedRufBefore,
            countedRufToNext: input.countedRufToNext,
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

        if (brush.entryMode === "note" && enableDrums) {
          drumSynthEngine.playPreviewHit(hand);
        }

        return {
          ...prev,
          bars: prev.bars.map((b) => (b.barNumber === barNumber ? res.bar : b)),
        };
      });
    },
    [
      brush.duration,
      brush.entryMode,
      brush.tuplet,
      buildBrushEventInput,
      enableDrums,
      stopPlayback,
      t,
    ],
  );

  const handlePlaceInsideTuplet = useCallback(
    (
      barNumber: number,
      tupletId: string,
      writtenOffset: Fraction,
      hand: Hand,
    ) => {
      stopPlayback();
      setState((prev) => {
        const targetBar = prev.bars.find((b) => b.barNumber === barNumber);
        if (!targetBar) return prev;

        const res = placeEventInsideTuplet(
          targetBar,
          tupletId,
          writtenOffset,
          buildBrushEventInput(hand),
        );

        if (!res.ok) {
          toast.error(
            res.reason === "overflow"
              ? t("playground:builder.errors.tupletOverflow")
              : t("playground:builder.errors.invalidGap"),
          );
          return prev;
        }

        if (brush.entryMode === "note" && enableDrums) {
          drumSynthEngine.playPreviewHit(hand);
        }

        return {
          ...prev,
          bars: prev.bars.map((b) => (b.barNumber === barNumber ? res.bar : b)),
        };
      });
    },
    [brush.entryMode, buildBrushEventInput, enableDrums, stopPlayback, t],
  );

  const selectedEventInfo = useMemo(() => {
    if (toolMode !== "select" || !selectedEventRef) return null;
    const bar = state.bars.find(
      (b) => b.barNumber === selectedEventRef.barNumber,
    );
    if (!bar) return null;
    const { positioned } = getPositionedBarItems(bar);
    const found = positioned.find(
      (p) => p.event.id === selectedEventRef.eventId,
    );
    if (!found) return null;
    return {
      barNumber: bar.barNumber,
      event: found.event,
      tuplet:
        found.tupletId && found.tupletRatio
          ? { id: found.tupletId, ratio: found.tupletRatio }
          : undefined,
    };
  }, [selectedEventRef, state.bars, toolMode]);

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

  const handleDeleteSelectedTuplet = useCallback(() => {
    if (!selectedEventInfo?.tuplet) return;
    const { barNumber, tuplet } = selectedEventInfo;
    stopPlayback();
    setState((prev) => ({
      ...prev,
      bars: prev.bars.map((b) =>
        b.barNumber === barNumber ? deleteTupletInBar(b, tuplet.id) : b,
      ),
    }));
    setSelectedEventRef(null);
  }, [selectedEventInfo, stopPlayback]);

  // Lightweight keyboard shortcuts
  useKeyboardShortcuts(
    [
      {
        keys: ["d"],
        onTrigger: () => {
          handleToolModeChange("draw");
        },
      },
      {
        keys: ["v"],
        onTrigger: () => {
          handleToolModeChange("select");
        },
      },
      ...BASE_DURATIONS.map((dur, idx) => ({
        keys: [String(idx + 1)],
        onTrigger: () => {
          if (toolMode === "draw") {
            handleBrushChange({ duration: dur });
          } else if (selectedEventInfo) {
            handleUpdateSelectedEvent({ duration: dur });
          }
        },
      })),
      {
        keys: ["."],
        onTrigger: () => {
          if (toolMode === "draw") {
            handleBrushChange({ dotted: !brush.dotted });
          } else if (selectedEventInfo) {
            handleUpdateSelectedEvent({
              dotted: !selectedEventInfo.event.dotted,
            });
          }
        },
      },
      {
        keys: ["Delete", "Backspace"],
        enabled:
          toolMode === "select" && selectedEventInfo?.event.type === "note",
        onTrigger: () => {
          handleDeleteSelectedEvent();
        },
      },
      {
        keys: ["Escape"],
        onTrigger: () => {
          if (toolMode === "select") {
            setSelectedEventRef(null);
          } else {
            handleToolModeChange("select");
          }
        },
      },
    ],
    {
      enabled: !isSettingsOpen && !isJsonOpen,
      ignoreWhenDialogOpen: true,
    },
  );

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

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => {
                setIsSettingsOpen(true);
              }}
            >
              <SettingsIcon className="size-3.5" />
              {t("playground:builder.settings.button")}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => {
                setIsJsonOpen(true);
              }}
            >
              <BracesIcon className="size-3.5" />
              {t("playground:builder.json.button")}
            </Button>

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
              toolMode={toolMode}
              onToolModeChange={handleToolModeChange}
              brush={brush}
              onBrushChange={handleBrushChange}
              selectedEvent={selectedEventInfo}
              onUpdateSelectedEvent={handleUpdateSelectedEvent}
              onDeleteSelectedEvent={handleDeleteSelectedEvent}
              onDeleteSelectedTuplet={handleDeleteSelectedTuplet}
              onClearSelectedEvent={() => {
                setSelectedEventRef(null);
              }}
            />

            <ZuendstoffScoreCanvas
              structure={state.structure}
              bars={state.bars}
              toolMode={toolMode}
              brush={brush}
              gridSubdivision={gridSubdivision}
              showGridlines={showGridlines}
              barsPerLine={barsPerLine}
              selectedEventId={
                toolMode === "select"
                  ? (selectedEventRef?.eventId ?? null)
                  : null
              }
              activeBar={activeBar}
              activeEventId={activeEventId}
              onSelectEvent={(barNumber, eventId) => {
                setSelectedEventRef(eventId ? { barNumber, eventId } : null);
              }}
              onPlaceAtGrid={handlePlaceAtGrid}
              onPlaceTuplet={handlePlaceTuplet}
              onPlaceInsideTuplet={handlePlaceInsideTuplet}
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

      <BuilderSettingsDialog
        open={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        enableDrums={enableDrums}
        onEnableDrumsChange={setEnableDrums}
        enableMetronome={enableMetronome}
        onEnableMetronomeChange={setEnableMetronome}
        countIn={countIn}
        onCountInChange={setCountIn}
        gridSubdivision={gridSubdivision}
        onGridSubdivisionChange={setGridSubdivision}
        showGridlines={showGridlines}
        onShowGridlinesChange={setShowGridlines}
        barsPerLine={barsPerLine}
        onBarsPerLineChange={setBarsPerLine}
      />

      <BuilderJsonDialog
        open={isJsonOpen}
        onOpenChange={setIsJsonOpen}
        state={state}
        onApply={(nextState) => {
          stopPlayback();
          setSelectedEventRef(null);
          setTimelineSelection(null);
          setState(nextState);
        }}
      />
    </div>
  );
}
