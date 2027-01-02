/*
 * (C) 2026. - Rafael Urben
 */

import { useTranslation } from "react-i18next";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Separator } from "@/shadcn/components/ui/separator.tsx";
import {
  BASE_DURATIONS,
  TUPLET_ACTUALS,
  type BaseDuration,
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

export type VorschlagChoice =
  "none" | "schlepp" | "double" | "single" | "double-before" | "auftakt-ruf";

export type NachschlagChoice =
  "none" | "single" | "double-after" | "double-between" | "gebundener-ruf";

export interface DrawBrush {
  entryMode: EntryMode;
  duration: BaseDuration;
  dotted: boolean;
  tuplet: TupletActual | null;
  vorschlag: VorschlagChoice;
  auftaktRufCount: number;
  nachschlag: NachschlagChoice;
  gebundenerRufCount: number;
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

function RestGlyphSvg({ duration }: Readonly<{ duration: BaseDuration }>) {
  switch (duration) {
    case 1:
      return (
        <svg
          viewBox="0 0 22 28"
          className="h-5 w-4 shrink-0"
          fill="none"
          aria-hidden="true"
        >
          <line
            x1="2"
            y1="12"
            x2="20"
            y2="12"
            stroke="currentColor"
            strokeWidth="1.2"
            opacity="0.45"
          />
          <rect x="6" y="12" width="10" height="4.5" fill="currentColor" />
        </svg>
      );
    case 2:
      return (
        <svg
          viewBox="0 0 22 28"
          className="h-5 w-4 shrink-0"
          fill="none"
          aria-hidden="true"
        >
          <line
            x1="2"
            y1="16"
            x2="20"
            y2="16"
            stroke="currentColor"
            strokeWidth="1.2"
            opacity="0.45"
          />
          <rect x="6" y="11.5" width="10" height="4.5" fill="currentColor" />
        </svg>
      );
    case 4:
      return (
        <svg
          viewBox="0 0 22 28"
          className="h-5 w-4 shrink-0"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M9 4 L14 10 L8.5 15 L14 20 C11 21.5, 8.5 23, 11.5 25.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 8:
    case 16:
    case 32:
    case 64: {
      const flagCount =
        duration === 8 ? 1 : duration === 16 ? 2 : duration === 32 ? 3 : 4;
      const stepY = flagCount === 4 ? 4 : 4.8;
      const startY = flagCount === 4 ? 6.5 : 8;
      return (
        <svg
          viewBox="0 0 22 28"
          className="h-5 w-4 shrink-0"
          fill="none"
          aria-hidden="true"
        >
          <line
            x1="14.5"
            y1="5"
            x2="8.5"
            y2="25"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {Array.from({ length: flagCount }, (_, idx) => {
            const fy = startY + idx * stepY;
            const fx = 13.5 - idx * 1.1;
            return (
              <g key={idx}>
                <circle cx={fx - 4} cy={fy} r={1.8} fill="currentColor" />
                <path
                  d={`M ${fx - 3} ${fy + 0.5} Q ${fx} ${fy + 1.8}, ${fx + 0.8} ${fy - 0.8}`}
                  stroke="currentColor"
                  strokeWidth="1.3"
                  fill="none"
                />
              </g>
            );
          })}
        </svg>
      );
    }
  }
}

function DurationGlyph({
  duration,
  isRest,
}: Readonly<{ duration: BaseDuration; isRest: boolean }>) {
  if (isRest) {
    return <RestGlyphSvg duration={duration} />;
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
    </svg>
  );
}

function normalizeOddRufCount(raw: number): number {
  const clamped = Math.max(3, Math.min(33, Math.round(raw)));
  return clamped % 2 === 0 ? Math.min(33, clamped + 1) : clamped;
}

function getSelectedVorschlagChoice(event: ScoreEvent): VorschlagChoice {
  if (event.uncountedRufBefore) return "auftakt-ruf";
  if (event.ornament?.kind === "schlepp") return "schlepp";
  if (event.ornament?.kind === "double") return "double";
  if (event.ghostBefore?.kind === "vorschlag") return "single";
  if (event.ghostBefore?.kind === "double-before") return "double-before";
  return "none";
}

function getSelectedNachschlagChoice(event: ScoreEvent): NachschlagChoice {
  if (event.countedRufToNext) return "gebundener-ruf";
  if (event.ghostAfter?.kind === "nachschlag") return "single";
  if (event.ghostAfter?.kind === "double-after-opposing") return "double-after";
  if (event.ghostAfter?.kind === "double-between") return "double-between";
  return "none";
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
  const isSelectedNote =
    isEditingSelected && selectedEvent.event.type === "note";
  const canEditEventControls = isDrawMode || isEditingSelected;
  const canEditOrnaments =
    (isDrawMode && brush.entryMode === "note") || isSelectedNote;

  const activeDuration = isEditingSelected
    ? selectedEvent.event.duration
    : brush.duration;
  const activeDotted = isEditingSelected
    ? Boolean(selectedEvent.event.dotted)
    : brush.dotted;

  const activeVorschlag: VorschlagChoice = isSelectedNote
    ? getSelectedVorschlagChoice(selectedEvent.event)
    : isDrawMode
      ? brush.vorschlag
      : "none";
  const activeNachschlag: NachschlagChoice = isSelectedNote
    ? getSelectedNachschlagChoice(selectedEvent.event)
    : isDrawMode
      ? brush.nachschlag
      : "none";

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

  const handleVorschlagSelect = (choice: VorschlagChoice) => {
    if (isDrawMode) {
      onBrushChange({ vorschlag: choice });
      return;
    }
    if (!selectedEvent) return;
    const mainHand: Hand = selectedEvent.event.hand ?? "right";
    const oppHand: Hand = mainHand === "right" ? "left" : "right";

    switch (choice) {
      case "none":
        onUpdateSelectedEvent({
          ornament: null,
          ghostBefore: null,
          uncountedRufBefore: null,
        });
        break;
      case "schlepp":
        onUpdateSelectedEvent({
          ornament: { kind: "schlepp" },
          ghostBefore: null,
          uncountedRufBefore: null,
        });
        break;
      case "double":
        onUpdateSelectedEvent({
          ornament: { kind: "double" },
          ghostBefore: null,
          uncountedRufBefore: null,
        });
        break;
      case "single":
        onUpdateSelectedEvent({
          ornament: null,
          ghostBefore: { kind: "vorschlag", hand: oppHand },
          uncountedRufBefore: null,
        });
        break;
      case "double-before":
        onUpdateSelectedEvent({
          ornament: null,
          ghostBefore: { kind: "double-before", hand: oppHand },
          uncountedRufBefore: null,
        });
        break;
      case "auftakt-ruf":
        onUpdateSelectedEvent({
          ornament: null,
          ghostBefore: null,
          uncountedRufBefore: selectedEvent.event.uncountedRufBefore ?? {
            startHand: mainHand,
            strokeCount: 5,
            tremoloSlashes: 2,
          },
        });
        break;
    }
  };

  const handleNachschlagSelect = (choice: NachschlagChoice) => {
    if (isDrawMode) {
      onBrushChange({ nachschlag: choice });
      return;
    }
    if (!selectedEvent) return;
    const mainHand: Hand = selectedEvent.event.hand ?? "right";
    const oppHand: Hand = mainHand === "right" ? "left" : "right";

    switch (choice) {
      case "none":
        onUpdateSelectedEvent({
          ghostAfter: null,
          countedRufToNext: null,
        });
        break;
      case "single":
        onUpdateSelectedEvent({
          ghostAfter: { kind: "nachschlag", hand: mainHand },
          countedRufToNext: null,
        });
        break;
      case "double-after":
        onUpdateSelectedEvent({
          ghostAfter: { kind: "double-after-opposing", hand: oppHand },
          countedRufToNext: null,
        });
        break;
      case "double-between":
        onUpdateSelectedEvent({
          ghostAfter: { kind: "double-between", hand: oppHand },
          countedRufToNext: null,
        });
        break;
      case "gebundener-ruf":
        onUpdateSelectedEvent({
          ghostAfter: null,
          countedRufToNext: selectedEvent.event.countedRufToNext ?? {
            strokeCount: 7,
            tremoloSlashes: 2,
          },
        });
        break;
    }
  };

  const activeAuftaktCount = isEditingSelected
    ? (selectedEvent.event.uncountedRufBefore?.strokeCount ?? 5)
    : brush.auftaktRufCount;
  const activeGebundenerCount = isEditingSelected
    ? (selectedEvent.event.countedRufToNext?.strokeCount ?? 7)
    : brush.gebundenerRufCount;

  const setAuftaktCount = (count: number) => {
    if (isDrawMode) {
      onBrushChange({ auftaktRufCount: count });
    } else if (selectedEvent?.event.uncountedRufBefore) {
      onUpdateSelectedEvent({
        uncountedRufBefore: {
          ...selectedEvent.event.uncountedRufBefore,
          strokeCount: count,
          tremoloSlashes: count <= 7 ? 2 : 3,
        },
      });
    }
  };

  const setGebundenerCount = (count: number) => {
    if (isDrawMode) {
      onBrushChange({ gebundenerRufCount: count });
    } else if (selectedEvent?.event.countedRufToNext) {
      onUpdateSelectedEvent({
        countedRufToNext: {
          ...selectedEvent.event.countedRufToNext,
          strokeCount: count,
          tremoloSlashes: count <= 7 ? 2 : 3,
        },
      });
    }
  };

  const vorschlagOptions: { id: VorschlagChoice; label: string }[] = [
    { id: "none", label: t("builder.ornaments.none") },
    { id: "schlepp", label: t("builder.ornaments.schlepp") },
    { id: "double", label: t("builder.ornaments.double") },
    { id: "single", label: t("builder.ghosts.single") },
    { id: "double-before", label: t("builder.ghosts.double") },
    { id: "auftakt-ruf", label: t("builder.ornaments.uncountedRuf") },
  ];

  const nachschlagOptions: { id: NachschlagChoice; label: string }[] = [
    { id: "none", label: t("builder.ornaments.none") },
    { id: "single", label: t("builder.ghosts.single") },
    { id: "double-after", label: t("builder.ghosts.double") },
    { id: "double-between", label: t("builder.ghosts.threeEr") },
    { id: "gebundener-ruf", label: t("builder.ornaments.countedRuf") },
  ];

  return (
    <div className="space-y-2 rounded-lg border border-border bg-card p-2.5">
      {/* Row 1: Mode | Note/Rest | Durations radio | Dotted | Tuplets radio (or Hand/Actions in Select) */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Draw vs Select radio switch */}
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
            {/* Note vs Rest radio switch */}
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

            {/* Duration radio switch (1 .. 1/64) */}
            <div className="flex flex-wrap items-center rounded-md bg-muted p-0.5">
              {BASE_DURATIONS.map((dur) => (
                <Button
                  key={dur}
                  type="button"
                  size="sm"
                  variant={activeDuration === dur ? "default" : "ghost"}
                  className="h-7 gap-1 px-2 text-xs"
                  title={t(`builder.durations.${dur}`)}
                  onClick={() => {
                    handleDurationClick(dur);
                  }}
                >
                  <DurationGlyph
                    duration={dur}
                    isRest={brush.entryMode === "rest"}
                  />
                  <span className="hidden sm:inline">
                    {DURATION_LABELS[dur]}
                  </span>
                </Button>
              ))}
            </div>

            {/* Dotted toggle */}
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

            <Separator orientation="vertical" className="h-6" />

            {/* Tuplet radio switch (Off / 3 / 5 / 6) on Row 1 */}
            <div className="flex items-center rounded-md bg-muted p-0.5">
              <Button
                type="button"
                size="sm"
                variant={brush.tuplet === null ? "default" : "ghost"}
                className="h-7 px-2 text-xs"
                title={t("builder.tuplets.off")}
                onClick={() => {
                  onBrushChange({ tuplet: null });
                }}
              >
                {t("builder.tuplets.off")}
              </Button>
              {TUPLET_ACTUALS.map((actual) => (
                <Button
                  key={actual}
                  type="button"
                  size="sm"
                  variant={brush.tuplet === actual ? "default" : "ghost"}
                  className="h-7 px-2 font-mono text-xs"
                  title={t(`builder.tuplets.t${actual}`)}
                  onClick={() => {
                    onBrushChange({ tuplet: actual });
                  }}
                >
                  {actual}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <>
            {/* Selected Event: Duration radio switch (disabled when nothing selected) */}
            <div className="flex flex-wrap items-center rounded-md bg-muted p-0.5">
              {BASE_DURATIONS.map((dur) => (
                <Button
                  key={dur}
                  type="button"
                  size="sm"
                  disabled={!canEditEventControls}
                  variant={
                    isEditingSelected && activeDuration === dur
                      ? "default"
                      : "ghost"
                  }
                  className="h-7 gap-1 px-2 text-xs"
                  title={t(`builder.durations.${dur}`)}
                  onClick={() => {
                    handleDurationClick(dur);
                  }}
                >
                  <DurationGlyph
                    duration={dur}
                    isRest={selectedEvent?.event.type === "rest"}
                  />
                  <span className="hidden sm:inline">
                    {DURATION_LABELS[dur]}
                  </span>
                </Button>
              ))}
            </div>

            <Button
              type="button"
              size="sm"
              disabled={!canEditEventControls}
              variant={
                isEditingSelected && activeDotted ? "default" : "outline"
              }
              className="h-8 px-2.5 text-xs font-semibold"
              title={t("builder.tools.dotted")}
              onClick={handleDotToggle}
            >
              • {t("builder.tools.dotted")}
            </Button>

            <Separator orientation="vertical" className="h-6" />
            <div className="flex items-center rounded-md bg-muted p-0.5">
              <Button
                type="button"
                size="sm"
                disabled={!isSelectedNote}
                variant={
                  isSelectedNote && selectedEvent.event.hand === "right"
                    ? "default"
                    : "ghost"
                }
                className="h-7 px-2.5 font-mono text-xs"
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
                disabled={!isSelectedNote}
                variant={
                  isSelectedNote && selectedEvent.event.hand === "left"
                    ? "default"
                    : "ghost"
                }
                className="h-7 px-2.5 font-mono text-xs"
                title={t("builder.tools.leftHandHint")}
                onClick={() => {
                  onUpdateSelectedEvent({ hand: "left" });
                }}
              >
                {t("builder.tools.leftHandShort")}
              </Button>
            </div>

            <div className="ml-auto flex items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!selectedEvent?.tuplet}
                className="h-7 gap-1 px-2 text-xs"
                onClick={onDeleteSelectedTuplet}
              >
                <Trash2Icon className="size-3.5" />
                {t("builder.tuplets.remove")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={!isSelectedNote}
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
                disabled={!isEditingSelected}
                className="h-7 w-7"
                aria-label={t("builder.selection.clear")}
                onClick={onClearSelectedEvent}
              >
                <XIcon className="size-3.5" />
              </Button>
            </div>
          </>
        )}
      </div>

      {/* Row 2 & Row 3: Vorschlag & Nachschlag (always rendered to keep height stable) */}
      <Separator />
      <div className="space-y-1.5 text-xs">
        {/* Row 2: Vorschlag */}
        <div className="flex min-h-8 flex-wrap items-center gap-2">
          <span className="w-20 shrink-0 font-medium text-muted-foreground">
            {t("builder.ornaments.vorschlagSection")}
          </span>
          <div className="flex flex-wrap items-center rounded-md bg-muted p-0.5">
            {vorschlagOptions.map((opt) => (
              <Button
                key={opt.id}
                type="button"
                size="sm"
                disabled={!canEditOrnaments}
                variant={
                  canEditOrnaments && activeVorschlag === opt.id
                    ? "default"
                    : "ghost"
                }
                className="h-7 px-2 text-xs"
                onClick={() => {
                  handleVorschlagSelect(opt.id);
                }}
              >
                {opt.label}
              </Button>
            ))}
          </div>

          {/* Auftakt-Ruf options only when Auftakt-Ruf is selected */}
          {canEditOrnaments && activeVorschlag === "auftakt-ruf" && (
            <div className="flex flex-wrap items-center gap-1">
              <div className="flex items-center gap-0.5">
                {AUFTAKT_RUF_PRESETS.map((n) => (
                  <Button
                    key={n}
                    type="button"
                    size="sm"
                    variant={activeAuftaktCount === n ? "secondary" : "ghost"}
                    className="h-6 px-1.5 text-[11px]"
                    onClick={() => {
                      setAuftaktCount(n);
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
                value={activeAuftaktCount}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isNaN(val)) {
                    setAuftaktCount(normalizeOddRufCount(val));
                  }
                }}
              />
              {isSelectedNote && selectedEvent.event.uncountedRufBefore && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 font-mono text-[11px]"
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
                  {selectedEvent.event.uncountedRufBefore.startHand === "right"
                    ? t("builder.tools.rightHandShort")
                    : t("builder.tools.leftHandShort")}
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Row 3: Nachschlag */}
        <div className="flex min-h-8 flex-wrap items-center gap-2">
          <span className="w-20 shrink-0 font-medium text-muted-foreground">
            {t("builder.ornaments.nachschlagSection")}
          </span>
          <div className="flex flex-wrap items-center rounded-md bg-muted p-0.5">
            {nachschlagOptions.map((opt) => (
              <Button
                key={opt.id}
                type="button"
                size="sm"
                disabled={!canEditOrnaments}
                variant={
                  canEditOrnaments && activeNachschlag === opt.id
                    ? "default"
                    : "ghost"
                }
                className="h-7 px-2 text-xs"
                onClick={() => {
                  handleNachschlagSelect(opt.id);
                }}
              >
                {opt.label}
              </Button>
            ))}
          </div>

          {/* Gebundener Ruf options only when Gebundener Ruf is selected */}
          {canEditOrnaments && activeNachschlag === "gebundener-ruf" && (
            <div className="flex flex-wrap items-center gap-1">
              <div className="flex items-center gap-0.5">
                {RUF_PRESETS.map((n) => (
                  <Button
                    key={n}
                    type="button"
                    size="sm"
                    variant={
                      activeGebundenerCount === n ? "secondary" : "ghost"
                    }
                    className="h-6 px-1.5 text-[11px]"
                    onClick={() => {
                      setGebundenerCount(n);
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
                value={activeGebundenerCount}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isNaN(val)) {
                    setGebundenerCount(normalizeOddRufCount(val));
                  }
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
