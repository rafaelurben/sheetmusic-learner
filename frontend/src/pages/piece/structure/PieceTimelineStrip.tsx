/*
 * (C) 2026. - Rafael Urben
 */
import { useMemo, useState } from "react";
import type { PieceStructureDto } from "@/api/generated/openapi";
import { Card, CardContent } from "@/shadcn/components/ui/card.tsx";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { evaluateBpmAt } from "@/service/metronomeUtils.ts";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import { RepeatIcon, TrendingUpIcon, XIcon } from "lucide-react";

interface PieceTimelineStripProps {
  pieceId: string;
  structure: PieceStructureDto;
  canEdit: boolean;
}

const BAR_WIDTH_PX = 28;

export default function PieceTimelineStrip({
  pieceId,
  structure,
  canEdit,
}: Readonly<PieceTimelineStripProps>) {
  const [dragStartBar, setDragStartBar] = useState<number | null>(null);
  const [dragEndBar, setDragEndBar] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const totalBars = structure.totalBars;
  const totalWidth = Math.max(totalBars * BAR_WIDTH_PX, 240);

  const selectionRange =
    dragStartBar !== null && dragEndBar !== null
      ? {
          start: Math.min(dragStartBar, dragEndBar),
          end: Math.max(dragStartBar, dragEndBar),
        }
      : null;

  const tempoSparklinePath = useMemo(() => {
    if (totalBars <= 0) return "";
    const samples: { x: number; bpm: number }[] = [];
    for (let bar = 1; bar <= totalBars; bar++) {
      const bpmStart = evaluateBpmAt(
        bar,
        1.0,
        structure.meterChanges,
        structure.tempoEvents,
      );
      const bpmMid = evaluateBpmAt(
        bar,
        2.5,
        structure.meterChanges,
        structure.tempoEvents,
      );
      samples.push({ x: (bar - 1) * BAR_WIDTH_PX, bpm: bpmStart });
      samples.push({ x: (bar - 0.5) * BAR_WIDTH_PX, bpm: bpmMid });
    }
    const lastBpm = evaluateBpmAt(
      totalBars,
      4.0,
      structure.meterChanges,
      structure.tempoEvents,
    );
    samples.push({ x: totalBars * BAR_WIDTH_PX, bpm: lastBpm });

    const bpms = samples.map((s) => s.bpm);
    const minBpm = Math.min(...bpms);
    const maxBpm = Math.max(...bpms);
    const span = maxBpm - minBpm;

    return samples
      .map((s, idx) => {
        const y = span < 0.01 ? 12 : 20 - ((s.bpm - minBpm) / span) * 16;
        return `${idx === 0 ? "M" : "L"} ${s.x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  }, [structure.meterChanges, structure.tempoEvents, totalBars]);

  if (totalBars <= 0) {
    return null;
  }

  const clearSelection = () => {
    setDragStartBar(null);
    setDragEndBar(null);
    setIsDragging(false);
  };

  const handleQuickRepeat = () => {
    if (!selectionRange) return;
    stompPublishingService.pieceStructureCommand(pieceId, {
      expectedVersion: structure.version,
      commandType: "UPSERT_REPEAT_RULE",
      payload: {
        startBar: selectionRange.start,
        endBar: selectionRange.end,
        repeatCount: 2,
        voltas: [],
      },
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
    stompPublishingService.pieceStructureCommand(pieceId, {
      expectedVersion: structure.version,
      commandType: "UPSERT_TEMPO_EVENT",
      payload: {
        type: "RAMP",
        startBar: selectionRange.start,
        startBeat: 1.0,
        endBar: selectionRange.end,
        endBeat: 1.0,
        targetBpm: Math.round(baseBpm * 1.15),
        curve: "LINEAR",
        label: "accel.",
      },
    });
    clearSelection();
  };

  return (
    <Card className="py-2">
      <CardContent className="space-y-1.5 px-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Timeline ({totalBars} bars)
            {canEdit && " · Drag bars to add repeat or ramp"}
          </span>
          {canEdit && selectionRange && !isDragging && (
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="secondary"
                className="h-6 gap-1 px-2 text-xs"
                onClick={handleQuickRepeat}
              >
                <RepeatIcon className="size-3" />
                Repeat {selectionRange.start}–{selectionRange.end} (2×)
              </Button>
              {selectionRange.end > selectionRange.start && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-6 gap-1 px-2 text-xs"
                  onClick={handleQuickRamp}
                >
                  <TrendingUpIcon className="size-3" />
                  Accel. {selectionRange.start}–{selectionRange.end}
                </Button>
              )}
              <Button
                size="icon-sm"
                variant="ghost"
                className="h-6 w-6"
                aria-label="Clear bar selection"
                onClick={clearSelection}
              >
                <XIcon className="size-3" />
              </Button>
            </div>
          )}
        </div>

        <div
          className="overflow-x-auto pb-1 select-none"
          onMouseUp={() => {
            setIsDragging(false);
          }}
          onMouseLeave={() => {
            setIsDragging(false);
          }}
        >
          <div style={{ width: `${totalWidth}px` }} className="space-y-1">
            {/* Bar ruler */}
            <div className="flex border-b border-border/60">
              {Array.from({ length: totalBars }, (_, idx) => {
                const bar = idx + 1;
                const isSelected =
                  selectionRange !== null &&
                  bar >= selectionRange.start &&
                  bar <= selectionRange.end;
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
                    className={`relative flex h-5 shrink-0 items-center justify-center border-r border-border/40 text-[10px] ${
                      canEdit ? "cursor-pointer" : ""
                    } ${
                      isSelected
                        ? "bg-primary/20 font-semibold text-foreground"
                        : "text-muted-foreground hover:bg-muted/60"
                    }`}
                  >
                    {bar}
                    {hasPause && (
                      <span
                        title={`Pause after bar ${bar}`}
                        className="absolute right-0 top-0 bottom-0 w-0.5 bg-amber-500"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Sections track */}
            {structure.sections.length > 0 && (
              <div className="relative h-5">
                {structure.sections.map((section) => (
                  <div
                    key={section.id}
                    style={{
                      left: `${(section.startBar - 1) * BAR_WIDTH_PX}px`,
                      width: `${(section.endBar - section.startBar + 1) * BAR_WIDTH_PX - 2}px`,
                    }}
                    title={`${section.name} (Bars ${section.startBar}–${section.endBar})`}
                    className="absolute top-0 bottom-0 flex items-center truncate rounded bg-secondary px-1 text-[10px] font-medium text-secondary-foreground"
                  >
                    {section.name}
                  </div>
                ))}
              </div>
            )}

            {/* Repeats track */}
            {structure.repeatRules.length > 0 && (
              <div className="relative h-4">
                {structure.repeatRules.map((rule) => (
                  <div
                    key={rule.id}
                    style={{
                      left: `${(rule.startBar - 1) * BAR_WIDTH_PX}px`,
                      width: `${(rule.endBar - rule.startBar + 1) * BAR_WIDTH_PX - 2}px`,
                    }}
                    title={`Repeat bars ${rule.startBar}–${rule.endBar} (${rule.repeatCount}×)`}
                    className="absolute top-0 bottom-0 flex items-center justify-between rounded-sm border-x-2 border-t border-primary/70 bg-primary/10 px-1 text-[9px] font-medium text-primary"
                  >
                    <span>|:</span>
                    <span>×{rule.repeatCount}</span>
                    <span>:|</span>
                  </div>
                ))}
              </div>
            )}

            {/* Tempo sparkline */}
            <svg
              width={totalWidth}
              height={24}
              className="block text-primary/80"
              aria-label="Tempo curve overview"
            >
              <path
                d={tempoSparklinePath}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
              />
            </svg>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
