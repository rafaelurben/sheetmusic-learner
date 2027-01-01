/*
 * (C) 2026. - Rafael Urben
 */

import { useTranslation } from "react-i18next";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import { Separator } from "@/shadcn/components/ui/separator.tsx";
import { Switch } from "@/shadcn/components/ui/switch.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shadcn/components/ui/select.tsx";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import {
  BASE_DURATIONS,
  type BaseDuration,
  type Hand,
  type NoteOrnament,
  type ScoreEvent,
} from "./types.ts";
import { Trash2Icon, XIcon } from "lucide-react";

export type EntryMode = "note" | "rest";
export type BarsPerLineOption = "2" | "4" | "6" | "8" | "scroll";

interface NotePaletteToolbarProps {
  entryMode: EntryMode;
  onEntryModeChange: (mode: EntryMode) => void;
  selectedDuration: BaseDuration;
  onDurationChange: (duration: BaseDuration) => void;
  dotted: boolean;
  onDottedChange: (dotted: boolean) => void;
  defaultHand: Hand;
  onDefaultHandChange: (hand: Hand) => void;
  gridSubdivision: BaseDuration;
  onGridSubdivisionChange: (sub: BaseDuration) => void;
  showGridlines: boolean;
  onShowGridlinesChange: (show: boolean) => void;
  barsPerLine: BarsPerLineOption;
  onBarsPerLineChange: (option: BarsPerLineOption) => void;
  selectedEvent: {
    barNumber: number;
    event: ScoreEvent;
    canHaveCountedRuf: boolean;
  } | null;
  onUpdateSelectedEvent: (patch: {
    duration?: BaseDuration;
    dotted?: boolean;
    hand?: Hand;
    ornament?: NoteOrnament | null;
    uncountedRufBefore?: ScoreEvent["uncountedRufBefore"] | null;
    countedRufToNext?: ScoreEvent["countedRufToNext"] | null;
  }) => void;
  onDeleteSelectedEvent: () => void;
  onClearSelectedEvent: () => void;
}

const DURATION_LABELS: Record<BaseDuration, string> = {
  1: "1",
  2: "1/2",
  4: "1/4",
  8: "1/8",
  16: "1/16",
  32: "1/32",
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
    duration === 8 ? 1 : duration === 16 ? 2 : duration === 32 ? 3 : 0;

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
      {dotted && <circle cx="16.5" cy="7" r="1.6" fill="currentColor" />}
    </svg>
  );
}

function normalizeOddRufCount(raw: number): number {
  const clamped = Math.max(3, Math.min(31, Math.round(raw)));
  return clamped % 2 === 0 ? clamped + 1 : clamped;
}

export default function NotePaletteToolbar({
  entryMode,
  onEntryModeChange,
  selectedDuration,
  onDurationChange,
  dotted,
  onDottedChange,
  defaultHand,
  onDefaultHandChange,
  gridSubdivision,
  onGridSubdivisionChange,
  showGridlines,
  onShowGridlinesChange,
  barsPerLine,
  onBarsPerLineChange,
  selectedEvent,
  onUpdateSelectedEvent,
  onDeleteSelectedEvent,
  onClearSelectedEvent,
}: Readonly<NotePaletteToolbarProps>) {
  const { t } = useTranslation("playground");

  const activeDuration = selectedEvent
    ? selectedEvent.event.duration
    : selectedDuration;
  const activeDotted = selectedEvent
    ? Boolean(selectedEvent.event.dotted)
    : dotted;

  const handleDurationClick = (dur: BaseDuration) => {
    onDurationChange(dur);
    if (selectedEvent) {
      onUpdateSelectedEvent({ duration: dur });
    }
  };

  const handleDotToggle = () => {
    const next = !activeDotted;
    onDottedChange(next);
    if (selectedEvent) {
      onUpdateSelectedEvent({ dotted: next });
    }
  };

  return (
    <div className="space-y-2 rounded-lg border border-border bg-card p-2.5">
      {/* Row 1: Entry tools + display options */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Note vs Rest */}
        <div className="flex items-center rounded-md bg-muted p-0.5">
          <Button
            type="button"
            size="sm"
            variant={entryMode === "note" ? "default" : "ghost"}
            className="h-7 px-2.5 text-xs"
            onClick={() => {
              onEntryModeChange("note");
            }}
          >
            {t("builder.tools.note")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={entryMode === "rest" ? "default" : "ghost"}
            className="h-7 px-2.5 text-xs"
            onClick={() => {
              onEntryModeChange("rest");
            }}
          >
            {t("builder.tools.rest")}
          </Button>
        </div>

        <Separator orientation="vertical" className="h-6" />

        {/* Duration selector */}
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
                isRest={entryMode === "rest" && !selectedEvent}
                dotted={false}
              />
              <span className="hidden sm:inline">{DURATION_LABELS[dur]}</span>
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

        <Separator orientation="vertical" className="h-6" />

        {/* Hand selector */}
        <div className="flex items-center rounded-md bg-muted p-0.5">
          <Button
            type="button"
            size="sm"
            variant={
              (selectedEvent?.event.hand ?? defaultHand) === "right"
                ? "default"
                : "ghost"
            }
            className="h-7 px-2 text-xs"
            title={t("builder.tools.rightHandHint")}
            onClick={() => {
              onDefaultHandChange("right");
              if (selectedEvent?.event.type === "note") {
                onUpdateSelectedEvent({ hand: "right" });
              }
            }}
          >
            {t("builder.tools.rightHandShort")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={
              (selectedEvent?.event.hand ?? defaultHand) === "left"
                ? "default"
                : "ghost"
            }
            className="h-7 px-2 text-xs"
            title={t("builder.tools.leftHandHint")}
            onClick={() => {
              onDefaultHandChange("left");
              if (selectedEvent?.event.type === "note") {
                onUpdateSelectedEvent({ hand: "left" });
              }
            }}
          >
            {t("builder.tools.leftHandShort")}
          </Button>
        </div>

        {/* Right-aligned canvas view controls */}
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Label
              htmlFor="builder-grid-snap"
              className="text-xs text-muted-foreground whitespace-nowrap"
            >
              {t("builder.view.grid")}
            </Label>
            <Select
              value={String(gridSubdivision)}
              onValueChange={(v) => {
                onGridSubdivisionChange(Number(v) as BaseDuration);
              }}
            >
              <SelectTrigger
                id="builder-grid-snap"
                className="h-7 w-20 text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="4">1/4</SelectItem>
                <SelectItem value="8">1/8</SelectItem>
                <SelectItem value="16">1/16</SelectItem>
                <SelectItem value="32">1/32</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-1.5">
            <Switch
              id="builder-show-gridlines"
              checked={showGridlines}
              onCheckedChange={onShowGridlinesChange}
            />
            <Label
              htmlFor="builder-show-gridlines"
              className="text-xs text-muted-foreground whitespace-nowrap"
            >
              {t("builder.view.gridlines")}
            </Label>
          </div>

          <div className="flex items-center gap-1.5">
            <Label
              htmlFor="builder-bars-per-line"
              className="text-xs text-muted-foreground whitespace-nowrap"
            >
              {t("builder.view.wrap")}
            </Label>
            <Select
              value={barsPerLine}
              onValueChange={(v) => {
                onBarsPerLineChange(v as BarsPerLineOption);
              }}
            >
              <SelectTrigger
                id="builder-bars-per-line"
                className="h-7 w-28 text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="2">
                  {t("builder.view.barsCount", { count: 2 })}
                </SelectItem>
                <SelectItem value="4">
                  {t("builder.view.barsCount", { count: 4 })}
                </SelectItem>
                <SelectItem value="6">
                  {t("builder.view.barsCount", { count: 6 })}
                </SelectItem>
                <SelectItem value="8">
                  {t("builder.view.barsCount", { count: 8 })}
                </SelectItem>
                <SelectItem value="scroll">
                  {t("builder.view.continuous")}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Row 2: Selected Note Ornaments & Rufe Inspector */}
      {selectedEvent?.event.type === "note" && (
        <>
          <Separator />
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="secondary" className="font-mono text-[11px]">
              {t("builder.selection.barNote", { bar: selectedEvent.barNumber })}
            </Badge>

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
                    // For 5er-Auftakt-Ruf ((5-1) % 4 === 0), tremolo starts on the same hand as Abschlag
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
                    max={31}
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

            {/* Counted-start Ruf to next counted note */}
            <div className="flex flex-wrap items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant={
                  selectedEvent.event.countedRufToNext ? "default" : "outline"
                }
                disabled={
                  !selectedEvent.canHaveCountedRuf &&
                  !selectedEvent.event.countedRufToNext
                }
                title={
                  selectedEvent.canHaveCountedRuf
                    ? t("builder.ornaments.countedRufHint")
                    : t("builder.ornaments.countedRufNeedsNextNote")
                }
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
                    max={31}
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

            <div className="ml-auto flex items-center gap-1">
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
          </div>
        </>
      )}
    </div>
  );
}
