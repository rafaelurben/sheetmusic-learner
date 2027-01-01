/*
 * (C) 2026. - Rafael Urben
 */

import { useTranslation } from "react-i18next";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Separator } from "@/shadcn/components/ui/separator.tsx";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import {
  BASE_DURATIONS,
  TUPLET_ACTUALS,
  type BaseDuration,
  type GhostAfterKind,
  type GhostBeforeKind,
  type Hand,
  type NoteOrnament,
  type ScoreEvent,
  type TupletActual,
  type TupletRatio,
} from "./types.ts";
import { MousePointer2Icon, PencilIcon, Trash2Icon, XIcon } from "lucide-react";

export type ToolMode = "draw" | "select";
export type EntryMode = "note" | "rest";
export type BarsPerLineOption = "2" | "4" | "6" | "8" | "scroll";

export interface DrawBrush {
  entryMode: EntryMode;
  duration: BaseDuration;
  dotted: boolean;
  tuplet: TupletActual | null;
  ornament: NoteOrnament | null;
  ghostBeforeKind: GhostBeforeKind | null;
  ghostAfterKind: GhostAfterKind | null;
  uncountedRufCount: number | null;
  countedRufCount: number | null;
}

interface NotePaletteToolbarProps {
  toolMode: ToolMode;
  onToolModeChange: (mode: ToolMode) => void;
  brush: DrawBrush;
  onBrushChange: (patch: Partial<DrawBrush>) => void;
  selectedEvent: {
    barNumber: number;
    event: ScoreEvent;
    tuplet?: { id: string; ratio: TupletRatio };
  } | null;
  onUpdateSelectedEvent: (patch: {
    duration?: BaseDuration;
    dotted?: boolean;
    hand?: Hand;
    ornament?: NoteOrnament | null;
    ghostBefore?: ScoreEvent["ghostBefore"] | null;
    ghostAfter?: ScoreEvent["ghostAfter"] | null;
    uncountedRufBefore?: ScoreEvent["uncountedRufBefore"] | null;
    countedRufToNext?: ScoreEvent["countedRufToNext"] | null;
  }) => void;
  onDeleteSelectedEvent: () => void;
  onDeleteSelectedTuplet: () => void;
  onClearSelectedEvent: () => void;
}

const DURATION_LABELS: Record<BaseDuration, string> = {
  1: "1",
  2: "1/2",
  4: "1/4",
  8: "1/8",
  16: "1/16",
  32: "1/32",
  64: "1/64",
};

const AUFTAKT_RUF_PRESETS = [5, 9, 13] as const;
const RUF_PRESETS = [5, 7, 9, 11, 15] as const;

function DurationGlyph({
  duration,
  isRest,
  dotted,
}: Readonly<{ duration: BaseDuration; isRest: boolean; dotted: boolean }>) {
  if (isRest) {
    return (
      <span className="font-mono text-xs font-semibold">
        {DURATION_LABELS[duration]}
        {dotted ? "." : ""}
      </span>
    );
  }
  const isHollow = duration === 1 || duration === 2;
  const hasStem = duration !== 1;
  const flags =
    duration === 8
      ? 1
      : duration === 16
        ? 2
        : duration === 32
          ? 3
          : duration === 64
            ? 4
            : 0;

  return (
    <svg
      viewBox="0 0 22 28"
      className="h-5 w-4 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="9"
        cy="7"
        r="3.8"
        fill={isHollow ? "none" : "currentColor"}
        stroke="currentColor"
        strokeWidth={isHollow ? "1.8" : "0.6"}
      />
      {hasStem && (
        <line
          x1="5.6"
          y1="7"
          x2="5.6"
          y2="24"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
      {flags >= 1 && (
        <path
          d="M5.6 24 C10 22.5, 13 19.5, 12 16"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
      {flags >= 2 && (
        <path
          d="M5.6 19.5 C10 18, 13 15, 12 11.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
      {flags >= 3 && (
        <path
          d="M5.6 15 C10 13.5, 13 10.5, 12 7"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
      {flags >= 4 && (
        <path
          d="M5.6 11.5 C10 10, 13 7, 12 3.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
      {dotted && <circle cx="16.5" cy="7" r="1.6" fill="currentColor" />}
    </svg>
  );
}

function normalizeOddRufCount(raw: number): number {
  const clamped = Math.max(3, Math.min(33, Math.round(raw)));
  return clamped % 2 === 0 ? Math.min(33, clamped + 1) : clamped;
}

export default function NotePaletteToolbar({
  toolMode,
  onToolModeChange,
  brush,
  onBrushChange,
  selectedEvent,
  onUpdateSelectedEvent,
  onDeleteSelectedEvent,
  onDeleteSelectedTuplet,
  onClearSelectedEvent,
}: Readonly<NotePaletteToolbarProps>) {
  const { t } = useTranslation("playground");

  const isDrawMode = toolMode === "draw";
  const isEditingSelected = !isDrawMode && selectedEvent !== null;

  const activeDuration = isEditingSelected
    ? selectedEvent.event.duration
    : brush.duration;
  const activeDotted = isEditingSelected
    ? Boolean(selectedEvent.event.dotted)
    : brush.dotted;

  const handleDurationClick = (dur: BaseDuration) => {
    if (isDrawMode) {
      onBrushChange({ duration: dur });
    } else if (selectedEvent) {
      onUpdateSelectedEvent({ duration: dur });
    }
  };

  const handleDotToggle = () => {
    if (isDrawMode) {
      onBrushChange({ dotted: !brush.dotted });
    } else if (selectedEvent) {
      onUpdateSelectedEvent({ dotted: !activeDotted });
    }
  };

  return (
    <div className="space-y-2 rounded-lg border border-border bg-card p-2.5">
      {/* Row 1: Tool Mode (Draw vs Select) + Duration/Mode controls */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Draw vs Select mode toggle */}
        <div className="flex items-center rounded-md bg-muted p-0.5">
          <Button
            type="button"
            size="sm"
            variant={isDrawMode ? "default" : "ghost"}
            className="h-7 gap-1.5 px-2.5 text-xs"
            title={t("builder.modes.drawHint")}
            onClick={() => {
              onToolModeChange("draw");
            }}
          >
            <PencilIcon className="size-3.5" />
            {t("builder.modes.draw")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={!isDrawMode ? "default" : "ghost"}
            className="h-7 gap-1.5 px-2.5 text-xs"
            title={t("builder.modes.selectHint")}
            onClick={() => {
              onToolModeChange("select");
            }}
          >
            <MousePointer2Icon className="size-3.5" />
            {t("builder.modes.select")}
          </Button>
        </div>

        <Separator orientation="vertical" className="h-6" />

        {isDrawMode ? (
          <>
            {/* Draw Brush: Note vs Rest */}
            <div className="flex items-center rounded-md bg-muted p-0.5">
              <Button
                type="button"
                size="sm"
                variant={brush.entryMode === "note" ? "default" : "ghost"}
                className="h-7 px-2.5 text-xs"
                onClick={() => {
                  onBrushChange({ entryMode: "note" });
                }}
              >
                {t("builder.tools.note")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={brush.entryMode === "rest" ? "default" : "ghost"}
                className="h-7 px-2.5 text-xs"
                onClick={() => {
                  onBrushChange({ entryMode: "rest" });
                }}
              >
                {t("builder.tools.rest")}
              </Button>
            </div>

            <Separator orientation="vertical" className="h-6" />

            {/* Draw Brush: Durations + Dot */}
            <div className="flex flex-wrap items-center gap-1">
              {BASE_DURATIONS.map((dur) => (
                <Button
                  key={dur}
                  type="button"
                  size="sm"
                  variant={activeDuration === dur ? "default" : "outline"}
                  className="h-8 gap-1 px-2 text-xs"
                  title={t(`builder.durations.${dur}`)}
                  onClick={() => {
                    handleDurationClick(dur);
                  }}
                >
                  <DurationGlyph
                    duration={dur}
                    isRest={brush.entryMode === "rest"}
                    dotted={false}
                  />
                  <span className="hidden sm:inline">
                    {DURATION_LABELS[dur]}
                  </span>
                </Button>
              ))}
              <Button
                type="button"
                size="sm"
                variant={activeDotted ? "default" : "outline"}
                className="h-8 px-2.5 text-xs font-semibold"
                title={t("builder.tools.dotted")}
                onClick={handleDotToggle}
              >
                • {t("builder.tools.dotted")}
              </Button>
            </div>
          </>
        ) : isEditingSelected ? (
          <>
            <Badge variant="secondary" className="font-mono text-[11px]">
              {t("builder.selection.barNote", { bar: selectedEvent.barNumber })}
            </Badge>
            {selectedEvent.tuplet && (
              <Badge variant="outline" className="font-mono text-[11px]">
                {selectedEvent.tuplet.ratio.actual}:
                {selectedEvent.tuplet.ratio.normal}
              </Badge>
            )}

            {/* Selected Event: Durations + Dot */}
            <div className="flex flex-wrap items-center gap-1">
              {BASE_DURATIONS.map((dur) => (
                <Button
                  key={dur}
                  type="button"
                  size="sm"
                  variant={activeDuration === dur ? "default" : "outline"}
                  className="h-8 gap-1 px-2 text-xs"
                  title={t(`builder.durations.${dur}`)}
                  onClick={() => {
                    handleDurationClick(dur);
                  }}
                >
                  <DurationGlyph
                    duration={dur}
                    isRest={selectedEvent.event.type === "rest"}
                    dotted={false}
                  />
                  <span className="hidden sm:inline">
                    {DURATION_LABELS[dur]}
                  </span>
                </Button>
              ))}
              <Button
                type="button"
                size="sm"
                variant={activeDotted ? "default" : "outline"}
                className="h-8 px-2.5 text-xs font-semibold"
                title={t("builder.tools.dotted")}
                onClick={handleDotToggle}
              >
                • {t("builder.tools.dotted")}
              </Button>
            </div>

            {selectedEvent.event.type === "note" && (
              <>
                <Separator orientation="vertical" className="h-6" />
                <div className="flex items-center rounded-md bg-muted p-0.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      selectedEvent.event.hand === "right" ? "default" : "ghost"
                    }
                    className="h-7 px-2 text-xs"
                    title={t("builder.tools.rightHandHint")}
                    onClick={() => {
                      onUpdateSelectedEvent({ hand: "right" });
                    }}
                  >
                    {t("builder.tools.rightHandShort")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      selectedEvent.event.hand === "left" ? "default" : "ghost"
                    }
                    className="h-7 px-2 text-xs"
                    title={t("builder.tools.leftHandHint")}
                    onClick={() => {
                      onUpdateSelectedEvent({ hand: "left" });
                    }}
                  >
                    {t("builder.tools.leftHandShort")}
                  </Button>
                </div>
              </>
            )}

            <div className="ml-auto flex items-center gap-1">
              {selectedEvent.tuplet && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={onDeleteSelectedTuplet}
                >
                  <Trash2Icon className="size-3.5" />
                  {t("builder.tuplets.remove")}
                </Button>
              )}
              {selectedEvent.event.type === "note" && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={onDeleteSelectedEvent}
                >
                  <Trash2Icon className="size-3.5" />
                  {t("builder.selection.deleteToRest")}
                </Button>
              )}
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                className="h-7 w-7"
                aria-label={t("builder.selection.clear")}
                onClick={onClearSelectedEvent}
              >
                <XIcon className="size-3.5" />
              </Button>
            </div>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">
            {t("builder.modes.selectEmptyHint")}
          </span>
        )}
      </div>

      {/* Row 2A: Draw Brush Tuplets, Ornaments & Rufe */}
      {isDrawMode && (
        <>
          <Separator />
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Tuplet selector (3, 5, 6) */}
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground">
                {t("builder.tuplets.label")}:
              </span>
              {TUPLET_ACTUALS.map((actual) => (
                <Button
                  key={actual}
                  type="button"
                  size="sm"
                  variant={brush.tuplet === actual ? "default" : "outline"}
                  className="h-7 px-2 font-mono text-xs"
                  title={t(`builder.tuplets.t${actual}`)}
                  onClick={() => {
                    onBrushChange({
                      tuplet: brush.tuplet === actual ? null : actual,
                    });
                  }}
                >
                  {actual}
                </Button>
              ))}
            </div>

            {brush.entryMode === "note" && (
              <>
                <Separator orientation="vertical" className="h-5" />

                {/* Schlepp / Doublé */}
                <div className="flex items-center gap-1">
                  <span className="text-muted-foreground">
                    {t("builder.ornaments.label")}:
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      brush.ornament?.kind === "schlepp" ? "default" : "outline"
                    }
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      onBrushChange({
                        ornament:
                          brush.ornament?.kind === "schlepp"
                            ? null
                            : { kind: "schlepp" },
                      });
                    }}
                  >
                    {t("builder.ornaments.schlepp")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      brush.ornament?.kind === "double" ? "default" : "outline"
                    }
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      onBrushChange({
                        ornament:
                          brush.ornament?.kind === "double"
                            ? null
                            : { kind: "double" },
                      });
                    }}
                  >
                    {t("builder.ornaments.double")}
                  </Button>
                </div>

                <Separator orientation="vertical" className="h-5" />

                {/* Uncounted ghost notes (Before & After) */}
                <div className="flex flex-wrap items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      brush.ghostBeforeKind === "vorschlag"
                        ? "default"
                        : "outline"
                    }
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      onBrushChange({
                        ghostBeforeKind:
                          brush.ghostBeforeKind === "vorschlag"
                            ? null
                            : "vorschlag",
                      });
                    }}
                  >
                    {t("builder.ghosts.vorschlag")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      brush.ghostBeforeKind === "double-before"
                        ? "default"
                        : "outline"
                    }
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      onBrushChange({
                        ghostBeforeKind:
                          brush.ghostBeforeKind === "double-before"
                            ? null
                            : "double-before",
                      });
                    }}
                  >
                    {t("builder.ghosts.doubleBefore")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      brush.ghostAfterKind === "nachschlag"
                        ? "default"
                        : "outline"
                    }
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      onBrushChange({
                        ghostAfterKind:
                          brush.ghostAfterKind === "nachschlag"
                            ? null
                            : "nachschlag",
                      });
                    }}
                  >
                    {t("builder.ghosts.nachschlag")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      brush.ghostAfterKind === "double-between"
                        ? "default"
                        : "outline"
                    }
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      onBrushChange({
                        ghostAfterKind:
                          brush.ghostAfterKind === "double-between"
                            ? null
                            : "double-between",
                      });
                    }}
                  >
                    {t("builder.ghosts.doubleBetween")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      brush.ghostAfterKind === "double-after-opposing"
                        ? "default"
                        : "outline"
                    }
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      onBrushChange({
                        ghostAfterKind:
                          brush.ghostAfterKind === "double-after-opposing"
                            ? null
                            : "double-after-opposing",
                      });
                    }}
                  >
                    {t("builder.ghosts.doubleAfterOpposing")}
                  </Button>
                </div>

                <Separator orientation="vertical" className="h-5" />

                {/* Direct Auftakt-Ruf on brush */}
                <div className="flex flex-wrap items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      brush.uncountedRufCount !== null ? "default" : "outline"
                    }
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      onBrushChange({
                        uncountedRufCount:
                          brush.uncountedRufCount !== null ? null : 5,
                      });
                    }}
                  >
                    {t("builder.ornaments.uncountedRuf")}
                  </Button>

                  {brush.uncountedRufCount !== null && (
                    <>
                      <div className="flex items-center gap-0.5">
                        {AUFTAKT_RUF_PRESETS.map((n) => (
                          <Button
                            key={n}
                            type="button"
                            size="sm"
                            variant={
                              brush.uncountedRufCount === n
                                ? "secondary"
                                : "ghost"
                            }
                            className="h-6 px-1.5 text-[11px]"
                            onClick={() => {
                              onBrushChange({ uncountedRufCount: n });
                            }}
                          >
                            {n}
                          </Button>
                        ))}
                      </div>
                      <Input
                        type="number"
                        min={3}
                        max={33}
                        step={2}
                        aria-label={t("builder.ornaments.rufCountAria")}
                        className="h-7 w-14 px-1.5 text-xs"
                        value={brush.uncountedRufCount}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (!Number.isNaN(val)) {
                            onBrushChange({
                              uncountedRufCount: normalizeOddRufCount(val),
                            });
                          }
                        }}
                      />
                    </>
                  )}
                </div>

                <Separator orientation="vertical" className="h-5" />

                {/* Direct Gebundener Ruf on brush */}
                <div className="flex flex-wrap items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={
                      brush.countedRufCount !== null ? "default" : "outline"
                    }
                    title={t("builder.ornaments.countedRufHint")}
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      onBrushChange({
                        countedRufCount:
                          brush.countedRufCount !== null ? null : 7,
                      });
                    }}
                  >
                    {t("builder.ornaments.countedRuf")}
                  </Button>

                  {brush.countedRufCount !== null && (
                    <>
                      <div className="flex items-center gap-0.5">
                        {RUF_PRESETS.map((n) => (
                          <Button
                            key={n}
                            type="button"
                            size="sm"
                            variant={
                              brush.countedRufCount === n
                                ? "secondary"
                                : "ghost"
                            }
                            className="h-6 px-1.5 text-[11px]"
                            onClick={() => {
                              onBrushChange({ countedRufCount: n });
                            }}
                          >
                            {n}
                          </Button>
                        ))}
                      </div>
                      <Input
                        type="number"
                        min={3}
                        max={33}
                        step={2}
                        aria-label={t("builder.ornaments.rufCountAria")}
                        className="h-7 w-14 px-1.5 text-xs"
                        value={brush.countedRufCount}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (!Number.isNaN(val)) {
                            onBrushChange({
                              countedRufCount: normalizeOddRufCount(val),
                            });
                          }
                        }}
                      />
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Row 2B: Selected Note Ornaments & Rufe Inspector (when in Select mode + Note selected) */}
      {isEditingSelected && selectedEvent.event.type === "note" && (
        <>
          <Separator />
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Schlepp / Doublé */}
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground">
                {t("builder.ornaments.label")}:
              </span>
              <Button
                type="button"
                size="sm"
                variant={
                  selectedEvent.event.ornament?.kind === "schlepp"
                    ? "default"
                    : "outline"
                }
                className="h-7 px-2 text-xs"
                onClick={() => {
                  onUpdateSelectedEvent({
                    ornament:
                      selectedEvent.event.ornament?.kind === "schlepp"
                        ? null
                        : { kind: "schlepp" },
                  });
                }}
              >
                {t("builder.ornaments.schlepp")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={
                  selectedEvent.event.ornament?.kind === "double"
                    ? "default"
                    : "outline"
                }
                className="h-7 px-2 text-xs"
                onClick={() => {
                  onUpdateSelectedEvent({
                    ornament:
                      selectedEvent.event.ornament?.kind === "double"
                        ? null
                        : { kind: "double" },
                  });
                }}
              >
                {t("builder.ornaments.double")}
              </Button>
            </div>

            <Separator orientation="vertical" className="h-5" />

            {/* Uncounted ghost notes (Before & After) on selected note */}
            <div className="flex flex-wrap items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant={
                  selectedEvent.event.ghostBefore?.kind === "vorschlag"
                    ? "default"
                    : "outline"
                }
                className="h-7 px-2 text-xs"
                onClick={() => {
                  const mainHand: Hand = selectedEvent.event.hand ?? "right";
                  const opp: Hand = mainHand === "right" ? "left" : "right";
                  onUpdateSelectedEvent({
                    ghostBefore:
                      selectedEvent.event.ghostBefore?.kind === "vorschlag"
                        ? null
                        : { kind: "vorschlag", hand: opp },
                  });
                }}
              >
                {t("builder.ghosts.vorschlag")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={
                  selectedEvent.event.ghostBefore?.kind === "double-before"
                    ? "default"
                    : "outline"
                }
                className="h-7 px-2 text-xs"
                onClick={() => {
                  const mainHand: Hand = selectedEvent.event.hand ?? "right";
                  const opp: Hand = mainHand === "right" ? "left" : "right";
                  onUpdateSelectedEvent({
                    ghostBefore:
                      selectedEvent.event.ghostBefore?.kind === "double-before"
                        ? null
                        : { kind: "double-before", hand: opp },
                  });
                }}
              >
                {t("builder.ghosts.doubleBefore")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={
                  selectedEvent.event.ghostAfter?.kind === "nachschlag"
                    ? "default"
                    : "outline"
                }
                className="h-7 px-2 text-xs"
                onClick={() => {
                  const mainHand: Hand = selectedEvent.event.hand ?? "right";
                  onUpdateSelectedEvent({
                    ghostAfter:
                      selectedEvent.event.ghostAfter?.kind === "nachschlag"
                        ? null
                        : { kind: "nachschlag", hand: mainHand },
                  });
                }}
              >
                {t("builder.ghosts.nachschlag")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={
                  selectedEvent.event.ghostAfter?.kind === "double-between"
                    ? "default"
                    : "outline"
                }
                className="h-7 px-2 text-xs"
                onClick={() => {
                  const mainHand: Hand = selectedEvent.event.hand ?? "right";
                  const opp: Hand = mainHand === "right" ? "left" : "right";
                  onUpdateSelectedEvent({
                    ghostAfter:
                      selectedEvent.event.ghostAfter?.kind === "double-between"
                        ? null
                        : { kind: "double-between", hand: opp },
                  });
                }}
              >
                {t("builder.ghosts.doubleBetween")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={
                  selectedEvent.event.ghostAfter?.kind ===
                  "double-after-opposing"
                    ? "default"
                    : "outline"
                }
                className="h-7 px-2 text-xs"
                onClick={() => {
                  const mainHand: Hand = selectedEvent.event.hand ?? "right";
                  const opp: Hand = mainHand === "right" ? "left" : "right";
                  onUpdateSelectedEvent({
                    ghostAfter:
                      selectedEvent.event.ghostAfter?.kind ===
                      "double-after-opposing"
                        ? null
                        : { kind: "double-after-opposing", hand: opp },
                  });
                }}
              >
                {t("builder.ghosts.doubleAfterOpposing")}
              </Button>
            </div>

            <Separator orientation="vertical" className="h-5" />

            {/* Uncounted-start Ruf before this note */}
            <div className="flex flex-wrap items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant={
                  selectedEvent.event.uncountedRufBefore ? "default" : "outline"
                }
                className="h-7 px-2 text-xs"
                onClick={() => {
                  if (selectedEvent.event.uncountedRufBefore) {
                    onUpdateSelectedEvent({ uncountedRufBefore: null });
                  } else {
                    const landingHand: Hand =
                      selectedEvent.event.hand ?? "right";
                    onUpdateSelectedEvent({
                      uncountedRufBefore: {
                        startHand: landingHand,
                        strokeCount: 5,
                        tremoloSlashes: 2,
                      },
                    });
                  }
                }}
              >
                {t("builder.ornaments.uncountedRuf")}
              </Button>

              {selectedEvent.event.uncountedRufBefore && (
                <>
                  <div className="flex items-center gap-0.5">
                    {AUFTAKT_RUF_PRESETS.map((n) => (
                      <Button
                        key={n}
                        type="button"
                        size="sm"
                        variant={
                          selectedEvent.event.uncountedRufBefore
                            ?.strokeCount === n
                            ? "secondary"
                            : "ghost"
                        }
                        className="h-6 px-1.5 text-[11px]"
                        onClick={() => {
                          if (!selectedEvent.event.uncountedRufBefore) return;
                          onUpdateSelectedEvent({
                            uncountedRufBefore: {
                              ...selectedEvent.event.uncountedRufBefore,
                              strokeCount: n,
                            },
                          });
                        }}
                      >
                        {n}
                      </Button>
                    ))}
                  </div>
                  <Input
                    type="number"
                    min={3}
                    max={33}
                    step={2}
                    aria-label={t("builder.ornaments.rufCountAria")}
                    className="h-7 w-14 px-1.5 text-xs"
                    value={selectedEvent.event.uncountedRufBefore.strokeCount}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (
                        !Number.isNaN(val) &&
                        selectedEvent.event.uncountedRufBefore
                      ) {
                        onUpdateSelectedEvent({
                          uncountedRufBefore: {
                            ...selectedEvent.event.uncountedRufBefore,
                            strokeCount: normalizeOddRufCount(val),
                          },
                        });
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px]"
                    title={t("builder.ornaments.rufStartHandHint")}
                    onClick={() => {
                      if (!selectedEvent.event.uncountedRufBefore) return;
                      onUpdateSelectedEvent({
                        uncountedRufBefore: {
                          ...selectedEvent.event.uncountedRufBefore,
                          startHand:
                            selectedEvent.event.uncountedRufBefore.startHand ===
                            "right"
                              ? "left"
                              : "right",
                        },
                      });
                    }}
                  >
                    {selectedEvent.event.uncountedRufBefore.startHand ===
                    "right"
                      ? t("builder.tools.rightHandShort")
                      : t("builder.tools.leftHandShort")}
                  </Button>
                </>
              )}
            </div>

            <Separator orientation="vertical" className="h-5" />

            {/* Gebundener Ruf to next counted note */}
            <div className="flex flex-wrap items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant={
                  selectedEvent.event.countedRufToNext ? "default" : "outline"
                }
                title={t("builder.ornaments.countedRufHint")}
                className="h-7 px-2 text-xs"
                onClick={() => {
                  if (selectedEvent.event.countedRufToNext) {
                    onUpdateSelectedEvent({ countedRufToNext: null });
                  } else {
                    onUpdateSelectedEvent({
                      countedRufToNext: {
                        strokeCount: 7,
                        tremoloSlashes: 2,
                      },
                    });
                  }
                }}
              >
                {t("builder.ornaments.countedRuf")}
              </Button>

              {selectedEvent.event.countedRufToNext && (
                <>
                  <div className="flex items-center gap-0.5">
                    {RUF_PRESETS.map((n) => (
                      <Button
                        key={n}
                        type="button"
                        size="sm"
                        variant={
                          selectedEvent.event.countedRufToNext?.strokeCount ===
                          n
                            ? "secondary"
                            : "ghost"
                        }
                        className="h-6 px-1.5 text-[11px]"
                        onClick={() => {
                          if (!selectedEvent.event.countedRufToNext) return;
                          onUpdateSelectedEvent({
                            countedRufToNext: {
                              ...selectedEvent.event.countedRufToNext,
                              strokeCount: n,
                            },
                          });
                        }}
                      >
                        {n}
                      </Button>
                    ))}
                  </div>
                  <Input
                    type="number"
                    min={3}
                    max={33}
                    step={2}
                    aria-label={t("builder.ornaments.rufCountAria")}
                    className="h-7 w-14 px-1.5 text-xs"
                    value={selectedEvent.event.countedRufToNext.strokeCount}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (
                        !Number.isNaN(val) &&
                        selectedEvent.event.countedRufToNext
                      ) {
                        onUpdateSelectedEvent({
                          countedRufToNext: {
                            ...selectedEvent.event.countedRufToNext,
                            strokeCount: normalizeOddRufCount(val),
                          },
                        });
                      }
                    }}
                  />
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
