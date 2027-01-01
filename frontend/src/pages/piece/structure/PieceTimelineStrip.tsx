/*
 * (C) 2026. - Rafael Urben
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  MeterChangeDto,
  PieceStructureDto,
} from "@/api/generated/openapi";
import { Card, CardContent } from "@/shadcn/components/ui/card.tsx";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/shadcn/components/ui/popover.tsx";
import TimeSignatureSelector from "@/pages/piece/structure/TimeSignatureSelector.tsx";
import NoteValueIcon from "@/components/NoteValueIcon.tsx";
import {
  applyTempoCurve,
  evaluateBpmAt,
  getMeterAtBar,
} from "@/service/metronomeUtils.ts";
import {
  formatDisplayBpm,
  resolveBpmDisplayUnit,
  roundEditableBpm,
  toDisplayBpm,
  toStoredBpm,
} from "@/service/meterUtils.ts";
import { parseNullableNumberFromInput } from "@/service/utils.ts";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import type { PieceStructureCommandRequestDto } from "@/interfaces/async/request/piece/PieceStructureCommandRequestDto.ts";
import {
  GaugeIcon,
  MusicIcon,
  RepeatIcon,
  TrendingUpIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import type { TimelineSelection } from "@/pages/piece/structure/timelineSelection.ts";

interface PieceTimelineStripProps {
  pieceId: string;
  structure: PieceStructureDto;
  canEdit: boolean;
  activeBar?: number | null;
  activeSectionId?: string;
  autoScrollActiveBar?: boolean;
  selectedElement?: TimelineSelection | null;
  onBarClick?: (bar: number) => void;
  onSectionClick?: (sectionPosition: number) => void;
  onSelectElement?: (selection: TimelineSelection) => void;
  onCommand?: (command: PieceStructureCommandRequestDto) => void;
}

const BAR_WIDTH_PX = 28;
const RAMP_SAMPLES = 12;

function barBeatToX(
  bar: number,
  beat: number,
  meterChanges: MeterChangeDto[],
): number {
  const meter = getMeterAtBar(bar, meterChanges);
  const fraction = Math.max(0, Math.min(1, (beat - 1) / meter.numerator));
  return (bar - 1 + fraction) * BAR_WIDTH_PX;
}

export default function PieceTimelineStrip({
  pieceId,
  structure,
  canEdit,
  activeBar,
  activeSectionId,
  autoScrollActiveBar = false,
  selectedElement,
  onBarClick,
  onSectionClick,
  onSelectElement,
  onCommand,
}: Readonly<PieceTimelineStripProps>) {
  const { t } = useTranslation("piece");
  const dispatchCommand = (command: PieceStructureCommandRequestDto) => {
    if (onCommand) {
      onCommand(command);
    } else {
      stompPublishingService.pieceStructureCommand(pieceId, command);
    }
  };
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [dragStartBar, setDragStartBar] = useState<number | null>(null);
  const [dragEndBar, setDragEndBar] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Quick tempo popover state
  const [tempoPopoverOpen, setTempoPopoverOpen] = useState(false);
  const [quickBpm, setQuickBpm] = useState<number | null>(120);
  const [quickBeat, setQuickBeat] = useState<number | null>(1);
  const [quickTempoLabel, setQuickTempoLabel] = useState("");

  // Quick meter popover state
  const [meterPopoverOpen, setMeterPopoverOpen] = useState(false);
  const [quickNumerator, setQuickNumerator] = useState<number | null>(4);
  const [quickDenominator, setQuickDenominator] = useState<number | null>(4);

  const totalBars = structure.totalBars;
  const totalWidth = Math.max(totalBars * BAR_WIDTH_PX, 240);

  useEffect(() => {
    if (
      !autoScrollActiveBar ||
      activeBar == null ||
      activeBar < 1 ||
      activeBar > totalBars
    ) {
      return;
    }

    const scrollContainer = scrollContainerRef.current;
    if (!scrollContainer) {
      return;
    }

    const { clientWidth, scrollWidth, scrollLeft } = scrollContainer;
    if (clientWidth <= 0 || scrollWidth <= clientWidth) {
      return;
    }

    const barLeft = (activeBar - 1) * BAR_WIDTH_PX;
    const barRight = activeBar * BAR_WIDTH_PX;
    const edgeMargin = Math.min(BAR_WIDTH_PX * 2, clientWidth * 0.2);

    const isOutOfView =
      barLeft < scrollLeft + edgeMargin ||
      barRight > scrollLeft + clientWidth - edgeMargin;

    if (!isOutOfView) {
      return;
    }

    const maxScrollLeft = scrollWidth - clientWidth;
    const targetScrollLeft = Math.max(
      0,
      Math.min(barLeft - clientWidth * 0.25, maxScrollLeft),
    );

    if (typeof scrollContainer.scrollTo === "function") {
      scrollContainer.scrollTo({
        left: targetScrollLeft,
        behavior: "smooth",
      });
    } else {
      scrollContainer.scrollLeft = targetScrollLeft;
    }
  }, [activeBar, autoScrollActiveBar, totalBars]);

  const sortedMeterChanges = useMemo(
    () => [...structure.meterChanges].sort((a, b) => a.startBar - b.startBar),
    [structure.meterChanges],
  );

  const selectionRange =
    dragStartBar !== null && dragEndBar !== null
      ? {
          start: Math.min(dragStartBar, dragEndBar),
          end: Math.max(dragStartBar, dragEndBar),
        }
      : null;

  const { tempoSparklinePath, tempoEventMarkers } = useMemo(() => {
    if (totalBars <= 0) {
      return {
        tempoSparklinePath: "",
        tempoEventMarkers: [] as {
          id: string;
          x: number;
          endX: number;
          y: number;
          title: string;
        }[],
      };
    }
    const endX = totalBars * BAR_WIDTH_PX;
    const points: { x: number; bpm: number }[] = [];
    const rawMarkers: {
      id: string;
      x: number;
      endX: number;
      bpm: number;
      title: string;
    }[] = [];

    let currentBpm =
      structure.tempoEvents.length > 0
        ? structure.tempoEvents[0].targetBpm
        : 120;
    let cursorX = 0;
    points.push({ x: 0, bpm: currentBpm });

    for (const event of structure.tempoEvents) {
      const eventStartX = barBeatToX(
        event.startBar,
        event.startBeat,
        structure.meterChanges,
      );

      // Hold previous BPM flat right up to eventStartX
      if (eventStartX > cursorX) {
        points.push({ x: eventStartX, bpm: currentBpm });
      }

      if (event.type === "SET") {
        // Crisp vertical step at eventStartX
        currentBpm = event.targetBpm;
        points.push({ x: eventStartX, bpm: currentBpm });
        const eventMeter = getMeterAtBar(
          event.startBar,
          structure.meterChanges,
        );
        const displayBpm = formatDisplayBpm(
          toDisplayBpm(
            event.targetBpm,
            eventMeter.denominator,
            eventMeter.bpmDisplayUnit,
          ),
        );
        rawMarkers.push({
          id: event.id,
          x: eventStartX,
          endX: eventStartX,
          bpm: currentBpm,
          title: `${t("timeline.tempoSetTitle", { bpm: displayBpm, bar: event.startBar, beat: event.startBeat })}${event.label ? ` · ${event.label}` : ""}`,
        });
        cursorX = eventStartX;
      } else {
        const rampEndBar = event.endBar ?? event.startBar;
        const rampEndX = barBeatToX(
          rampEndBar,
          event.endBeat ?? event.startBeat,
          structure.meterChanges,
        );
        const startBpm = event.startBpm ?? currentBpm;
        if (startBpm !== currentBpm) {
          points.push({ x: eventStartX, bpm: startBpm });
        }
        const curve = event.curve ?? "LINEAR";
        for (let i = 1; i <= RAMP_SAMPLES; i++) {
          const u = i / RAMP_SAMPLES;
          const sampleX = eventStartX + (rampEndX - eventStartX) * u;
          const sampleBpm = applyTempoCurve(
            curve,
            startBpm,
            event.targetBpm,
            u,
          );
          points.push({ x: sampleX, bpm: sampleBpm });
        }
        const startMeter = getMeterAtBar(
          event.startBar,
          structure.meterChanges,
        );
        const endMeter = getMeterAtBar(rampEndBar, structure.meterChanges);
        rawMarkers.push({
          id: event.id,
          x: eventStartX,
          endX: rampEndX,
          bpm: startBpm,
          title: `${t("timeline.tempoRampTitle", {
            startBpm: formatDisplayBpm(
              toDisplayBpm(
                startBpm,
                startMeter.denominator,
                startMeter.bpmDisplayUnit,
              ),
            ),
            targetBpm: formatDisplayBpm(
              toDisplayBpm(
                event.targetBpm,
                endMeter.denominator,
                endMeter.bpmDisplayUnit,
              ),
            ),
            startBar: event.startBar,
            startBeat: event.startBeat,
            endBar: rampEndBar,
            endBeat: event.endBeat ?? event.startBeat,
          })}${event.label ? ` · ${event.label}` : ""}`,
        });
        currentBpm = event.targetBpm;
        cursorX = rampEndX;
      }
    }

    if (cursorX < endX) {
      points.push({ x: endX, bpm: currentBpm });
    }

    const bpms = points.map((p) => p.bpm);
    const minBpm = Math.min(...bpms);
    const maxBpm = Math.max(...bpms);
    const span = maxBpm - minBpm;

    const toY = (bpm: number) =>
      span < 0.01 ? 12 : 20 - ((bpm - minBpm) / span) * 16;

    const path = points
      .map((p, idx) => {
        const y = toY(p.bpm);
        return `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");

    const markers = rawMarkers.map((m) => ({
      id: m.id,
      x: m.x,
      endX: m.endX,
      y: toY(m.bpm),
      title: m.title,
    }));

    return { tempoSparklinePath: path, tempoEventMarkers: markers };
  }, [structure.meterChanges, structure.tempoEvents, t, totalBars]);

  if (totalBars <= 0) {
    return null;
  }

  const clearSelection = () => {
    setDragStartBar(null);
    setDragEndBar(null);
    setIsDragging(false);
    setTempoPopoverOpen(false);
    setMeterPopoverOpen(false);
  };

  const handleQuickRepeat = () => {
    if (!selectionRange) return;
    dispatchCommand({
      expectedVersion: structure.version,
      commandType: "UPSERT_REPEAT_RULE",
      startBar: selectionRange.start,
      endBar: selectionRange.end,
      repeatCount: 2,
      voltas: [],
    });
    clearSelection();
  };

  const handleQuickRamp = () => {
    if (!selectionRange) return;
    const baseBpm = evaluateBpmAt(
      selectionRange.start,
      1.0,
      structure.meterChanges,
      structure.tempoEvents,
    );
    dispatchCommand({
      expectedVersion: structure.version,
      commandType: "UPSERT_TEMPO_EVENT",
      type: "RAMP",
      startBar: selectionRange.start,
      startBeat: 1.0,
      endBar: selectionRange.end,
      endBeat: 1.0,
      targetBpm: Math.round(baseBpm * 1.15),
      curve: "LINEAR",
      label: "accel.",
    });
    clearSelection();
  };

  const handleOpenTempoPopover = (open: boolean) => {
    setTempoPopoverOpen(open);
    if (open && selectionRange) {
      const activeBpm = evaluateBpmAt(
        selectionRange.start,
        1.0,
        structure.meterChanges,
        structure.tempoEvents,
      );
      const activeMeter = getMeterAtBar(
        selectionRange.start,
        structure.meterChanges,
      );
      setQuickBpm(
        roundEditableBpm(
          toDisplayBpm(
            activeBpm,
            activeMeter.denominator,
            activeMeter.bpmDisplayUnit,
          ),
        ),
      );
      setQuickBeat(1);
      setQuickTempoLabel("");
    }
  };

  const handleQuickTempoSubmit = () => {
    if (!selectionRange) return;
    if (!quickBpm || quickBpm <= 0 || !quickBeat || quickBeat < 1) {
      toast.error(t("timeline.invalidTempo"));
      return;
    }
    const activeMeter = getMeterAtBar(
      selectionRange.start,
      structure.meterChanges,
    );
    dispatchCommand({
      expectedVersion: structure.version,
      commandType: "UPSERT_TEMPO_EVENT",
      type: "SET",
      startBar: selectionRange.start,
      startBeat: quickBeat,
      targetBpm: toStoredBpm(
        quickBpm,
        activeMeter.denominator,
        activeMeter.bpmDisplayUnit,
      ),
      label: quickTempoLabel.trim() || null,
    });
    clearSelection();
  };

  const handleOpenMeterPopover = (open: boolean) => {
    setMeterPopoverOpen(open);
    if (open && selectionRange) {
      const activeMeter = getMeterAtBar(
        selectionRange.start,
        structure.meterChanges,
      );
      setQuickNumerator(activeMeter.numerator);
      setQuickDenominator(activeMeter.denominator);
    }
  };

  const handleQuickMeterSubmit = () => {
    if (!selectionRange) return;
    if (
      !quickNumerator ||
      !quickDenominator ||
      quickNumerator < 1 ||
      quickDenominator < 1
    ) {
      toast.error(t("timeline.invalidMeter"));
      return;
    }
    dispatchCommand({
      expectedVersion: structure.version,
      commandType: "UPSERT_METER_CHANGE",
      startBar: selectionRange.start,
      numerator: quickNumerator,
      denominator: quickDenominator,
    });
    clearSelection();
  };

  return (
    <Card className="w-full min-w-0 shrink-0 overflow-hidden py-2">
      <CardContent className="w-full min-w-0 space-y-1.5 px-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {t("timeline.heading", {
              bars: t("structure.barCount", { count: totalBars }),
            })}
            {activeBar
              ? ` · ${t("timeline.activeBar", { bar: activeBar })}`
              : ""}
            {canEdit
              ? ` · ${t("timeline.editHint")}`
              : onBarClick
                ? ` · ${t("timeline.jumpHint")}`
                : ""}
          </span>
          {canEdit && selectionRange && !isDragging && (
            <div className="flex flex-wrap items-center gap-1">
              {selectionRange.start === selectionRange.end && (
                <>
                  <Popover
                    open={tempoPopoverOpen}
                    onOpenChange={handleOpenTempoPopover}
                  >
                    <PopoverTrigger asChild>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-6 gap-1 px-2 text-xs"
                      >
                        <GaugeIcon className="size-3" />
                        {t("timeline.quickTempoButton", {
                          bar: selectionRange.start,
                        })}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-60 space-y-2 p-3" align="end">
                      <div className="text-xs font-medium">
                        {t("timeline.quickTempoTitle", {
                          bar: selectionRange.start,
                        })}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            {(() => {
                              const meter = getMeterAtBar(
                                selectionRange.start,
                                structure.meterChanges,
                              );
                              const unit = resolveBpmDisplayUnit(
                                meter.denominator,
                                meter.bpmDisplayUnit,
                              );
                              return unit ? (
                                <NoteValueIcon unit={unit} />
                              ) : null;
                            })()}
                            <span>{t("timeline.bpm")}</span>
                          </Label>
                          <Input
                            className="mt-1 h-8"
                            type="number"
                            min={1}
                            step="any"
                            value={quickBpm ?? ""}
                            onChange={(e) => {
                              setQuickBpm(
                                parseNullableNumberFromInput(e.target.value),
                              );
                            }}
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground">
                            {t("timeline.beat")}
                          </Label>
                          <Input
                            className="mt-1 h-8"
                            type="number"
                            min={1}
                            step={0.25}
                            value={quickBeat ?? ""}
                            onChange={(e) => {
                              setQuickBeat(
                                parseNullableNumberFromInput(e.target.value),
                              );
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground">
                          {t("timeline.labelOptional")}
                        </Label>
                        <Input
                          className="mt-1 h-8"
                          maxLength={40}
                          placeholder={t("timeline.labelPlaceholder")}
                          value={quickTempoLabel}
                          onChange={(e) => {
                            setQuickTempoLabel(e.target.value);
                          }}
                        />
                      </div>
                      <div className="flex justify-end">
                        <Button size="sm" onClick={handleQuickTempoSubmit}>
                          {t("timeline.addTempo")}
                        </Button>
                      </div>
                    </PopoverContent>
                  </Popover>

                  <Popover
                    open={meterPopoverOpen}
                    onOpenChange={handleOpenMeterPopover}
                  >
                    <PopoverTrigger asChild>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-6 gap-1 px-2 text-xs"
                      >
                        <MusicIcon className="size-3" />
                        {t("timeline.quickMeterButton", {
                          bar: selectionRange.start,
                        })}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-52 space-y-2 p-3" align="end">
                      <div className="text-xs font-medium">
                        {t("timeline.quickMeterTitle", {
                          bar: selectionRange.start,
                        })}
                      </div>
                      <TimeSignatureSelector
                        numerator={quickNumerator}
                        denominator={quickDenominator}
                        onSignatureChange={(val) => {
                          if (val.numerator !== undefined)
                            setQuickNumerator(val.numerator);
                          if (val.denominator !== undefined)
                            setQuickDenominator(val.denominator);
                        }}
                      />
                      <div className="flex justify-end">
                        <Button size="sm" onClick={handleQuickMeterSubmit}>
                          {t("structure.meter.add")}
                        </Button>
                      </div>
                    </PopoverContent>
                  </Popover>
                </>
              )}

              <Button
                size="sm"
                variant="secondary"
                className="h-6 gap-1 px-2 text-xs"
                onClick={handleQuickRepeat}
              >
                <RepeatIcon className="size-3" />
                {t("timeline.quickRepeat", {
                  start: selectionRange.start,
                  end: selectionRange.end,
                })}
              </Button>
              {selectionRange.end > selectionRange.start && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-6 gap-1 px-2 text-xs"
                  onClick={handleQuickRamp}
                >
                  <TrendingUpIcon className="size-3" />
                  {t("timeline.quickAccel", {
                    start: selectionRange.start,
                    end: selectionRange.end,
                  })}
                </Button>
              )}
              <Button
                size="icon-sm"
                variant="ghost"
                className="h-6 w-6"
                aria-label={t("timeline.clearSelectionAriaLabel")}
                onClick={clearSelection}
              >
                <XIcon className="size-3" />
              </Button>
            </div>
          )}
        </div>

        <div
          ref={scrollContainerRef}
          data-timeline-scroll-container="true"
          className="w-full max-w-full overflow-x-auto pb-1 select-none"
          onMouseUp={() => {
            setIsDragging(false);
          }}
          onMouseLeave={() => {
            setIsDragging(false);
          }}
        >
          <div
            style={{ width: `${totalWidth}px` }}
            className="relative space-y-1"
          >
            {activeBar != null && activeBar >= 1 && activeBar <= totalBars && (
              <div
                aria-hidden="true"
                data-active-bar-indicator={activeBar}
                style={{
                  left: `${(activeBar - 1) * BAR_WIDTH_PX}px`,
                  width: `${BAR_WIDTH_PX}px`,
                }}
                className="pointer-events-none absolute top-0 bottom-0 z-10 border-l-2 border-primary bg-primary/10"
              />
            )}

            {/* Bar ruler */}
            <div className="flex border-b border-border/60">
              {Array.from({ length: totalBars }, (_, idx) => {
                const bar = idx + 1;
                const isSelected =
                  selectionRange !== null &&
                  bar >= selectionRange.start &&
                  bar <= selectionRange.end;
                const isActiveBar = activeBar === bar;
                const hasPause = structure.pauseRules.some(
                  (p) => p.afterBar === bar,
                );
                return (
                  <div
                    key={bar}
                    style={{ width: `${BAR_WIDTH_PX}px` }}
                    data-bar={bar}
                    onMouseDown={() => {
                      if (!canEdit) return;
                      setDragStartBar(bar);
                      setDragEndBar(bar);
                      setIsDragging(true);
                    }}
                    onMouseEnter={() => {
                      if (isDragging) {
                        setDragEndBar(bar);
                      }
                    }}
                    onClick={
                      !canEdit && onBarClick
                        ? () => {
                            onBarClick(bar);
                          }
                        : undefined
                    }
                    className={`relative flex h-5 shrink-0 items-center justify-center border-r border-border/40 text-[10px] ${
                      canEdit || onBarClick ? "cursor-pointer" : ""
                    } ${
                      isActiveBar
                        ? "bg-primary font-semibold text-primary-foreground"
                        : isSelected
                          ? "bg-primary/20 font-semibold text-foreground"
                          : "text-muted-foreground hover:bg-muted/60"
                    }`}
                  >
                    {bar}
                    {hasPause && (
                      <span
                        title={t("structure.pauses.pauseAfterBar", { bar })}
                        className="absolute right-0 top-0 bottom-0 w-0.5 bg-amber-500"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Meter changes track */}
            {sortedMeterChanges.length > 0 && (
              <div className="relative h-4" data-track="meter">
                {sortedMeterChanges.map((meterChange, idx) => {
                  const nextStartBar = sortedMeterChanges[idx + 1]?.startBar;
                  const endBar = nextStartBar
                    ? Math.max(meterChange.startBar, nextStartBar - 1)
                    : totalBars;
                  const isSelected =
                    selectedElement?.type === "meter" &&
                    selectedElement.id === meterChange.id;
                  return (
                    <div
                      key={meterChange.id}
                      data-meter-change-id={meterChange.id}
                      data-selected={isSelected || undefined}
                      style={{
                        left: `${(meterChange.startBar - 1) * BAR_WIDTH_PX}px`,
                        width: `${(endBar - meterChange.startBar + 1) * BAR_WIDTH_PX - 2}px`,
                      }}
                      title={t("timeline.meterTooltip", {
                        numerator: meterChange.numerator,
                        denominator: meterChange.denominator,
                        startBar: meterChange.startBar,
                        endBar,
                      })}
                      onClick={
                        onSelectElement
                          ? () => {
                              onSelectElement({
                                type: "meter",
                                id: meterChange.id,
                              });
                            }
                          : undefined
                      }
                      className={`absolute top-0 bottom-0 flex items-center truncate rounded-sm border-l-2 px-1 text-[9px] font-medium transition-colors ${
                        onSelectElement ? "cursor-pointer" : ""
                      } ${
                        isSelected
                          ? "border-primary bg-primary/20 text-primary ring-1 ring-primary"
                          : "border-foreground/40 bg-muted/70 text-foreground/80 hover:bg-muted"
                      }`}
                    >
                      {meterChange.numerator}/{meterChange.denominator}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Sections track */}
            {structure.sections.length > 0 && (
              <div className="relative h-5">
                {structure.sections.map((section) => {
                  const isActive = activeSectionId === section.id;
                  const isSelected =
                    selectedElement?.type === "section" &&
                    selectedElement.id === section.id;
                  const clickable = Boolean(onSectionClick ?? onSelectElement);
                  return (
                    <div
                      key={section.id}
                      data-section-id={section.id}
                      data-selected={isSelected || undefined}
                      style={{
                        left: `${(section.startBar - 1) * BAR_WIDTH_PX}px`,
                        width: `${(section.endBar - section.startBar + 1) * BAR_WIDTH_PX - 2}px`,
                      }}
                      title={t("timeline.sectionTooltip", {
                        name: section.name,
                        startBar: section.startBar,
                        endBar: section.endBar,
                      })}
                      onClick={
                        clickable
                          ? () => {
                              onSectionClick?.(section.position);
                              onSelectElement?.({
                                type: "section",
                                id: section.id,
                              });
                            }
                          : undefined
                      }
                      className={`absolute top-0 bottom-0 flex items-center truncate rounded px-1 text-[10px] font-medium transition-colors ${
                        clickable ? "cursor-pointer" : ""
                      } ${
                        isActive || isSelected
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                      }`}
                    >
                      {section.name}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Repeats track */}
            {structure.repeatRules.length > 0 && (
              <div className="relative h-4">
                {structure.repeatRules.map((rule) => {
                  const isSelected =
                    selectedElement?.type === "repeat" &&
                    selectedElement.id === rule.id;
                  return (
                    <div
                      key={rule.id}
                      data-repeat-rule-id={rule.id}
                      data-selected={isSelected || undefined}
                      style={{
                        left: `${(rule.startBar - 1) * BAR_WIDTH_PX}px`,
                        width: `${(rule.endBar - rule.startBar + 1) * BAR_WIDTH_PX - 2}px`,
                      }}
                      title={t("timeline.repeatTooltip", {
                        startBar: rule.startBar,
                        endBar: rule.endBar,
                        count: rule.repeatCount,
                      })}
                      onClick={
                        onSelectElement
                          ? () => {
                              onSelectElement({
                                type: "repeat",
                                id: rule.id,
                              });
                            }
                          : undefined
                      }
                      className={`absolute top-0 bottom-0 flex items-center justify-between rounded-sm border-x-2 border-t border-primary/70 px-1 text-[9px] font-medium text-primary transition-colors ${
                        onSelectElement ? "cursor-pointer" : ""
                      } ${
                        isSelected
                          ? "bg-primary/25 ring-1 ring-primary"
                          : "bg-primary/10 hover:bg-primary/20"
                      }`}
                    >
                      <span>|:</span>
                      <span>×{rule.repeatCount}</span>
                      <span>:|</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Voltas track */}
            {structure.repeatRules.some(
              (r) => r.voltas && r.voltas.length > 0,
            ) && (
              <div className="relative h-4">
                {structure.repeatRules.flatMap((rule) =>
                  (rule.voltas ?? []).map((volta) => {
                    const label = [...volta.passes]
                      .sort((a, b) => a - b)
                      .map((p) => `${p}.`)
                      .join(", ");
                    const isSelected =
                      selectedElement?.type === "volta" &&
                      selectedElement.id === volta.id;
                    return (
                      <div
                        key={volta.id}
                        data-volta-id={volta.id}
                        data-selected={isSelected || undefined}
                        style={{
                          left: `${(volta.startBar - 1) * BAR_WIDTH_PX}px`,
                          width: `${(volta.endBar - volta.startBar + 1) * BAR_WIDTH_PX - 2}px`,
                        }}
                        title={t("timeline.voltaTooltip", {
                          label,
                          startBar: volta.startBar,
                          endBar: volta.endBar,
                        })}
                        onClick={
                          onSelectElement
                            ? () => {
                                onSelectElement({
                                  type: "volta",
                                  id: volta.id,
                                  repeatRuleId: rule.id,
                                });
                              }
                            : undefined
                        }
                        className={`absolute top-0 bottom-0 flex items-center truncate border-t border-l border-primary/80 px-1 text-[9px] font-semibold text-primary transition-colors ${
                          onSelectElement ? "cursor-pointer" : ""
                        } ${
                          isSelected
                            ? "bg-primary/25 ring-1 ring-primary"
                            : "bg-primary/5 hover:bg-primary/15"
                        }`}
                      >
                        {label}
                      </div>
                    );
                  }),
                )}
              </div>
            )}

            {/* Tempo sparkline */}
            <svg
              width={totalWidth}
              height={24}
              className="block text-primary/80"
              aria-label={t("timeline.tempoCurveAriaLabel")}
            >
              <path
                d={tempoSparklinePath}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
              />
              {tempoEventMarkers.map((marker) => {
                const isSelected =
                  selectedElement?.type === "tempo" &&
                  selectedElement.id === marker.id;
                const hitX = Math.max(0, marker.x - 6);
                const hitWidth = Math.max(12, marker.endX - marker.x + 12);
                const circleCx = Math.min(
                  totalWidth - 4,
                  Math.max(4, marker.x),
                );
                return (
                  <g
                    key={marker.id}
                    data-tempo-event-id={marker.id}
                    data-selected={isSelected || undefined}
                    className={onSelectElement ? "cursor-pointer" : undefined}
                    onClick={
                      onSelectElement
                        ? () => {
                            onSelectElement({
                              type: "tempo",
                              id: marker.id,
                            });
                          }
                        : undefined
                    }
                  >
                    <title>{marker.title}</title>
                    <rect
                      x={hitX}
                      y={0}
                      width={hitWidth}
                      height={24}
                      fill="transparent"
                    />
                    <circle
                      cx={circleCx}
                      cy={marker.y}
                      r={isSelected ? 4.5 : 3}
                      fill="currentColor"
                      className={
                        isSelected ? "stroke-background stroke-[1.5]" : ""
                      }
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
