/*
 * (C) 2026. - Rafael Urben
 */

import { useMemo, useState, type MouseEvent } from "react";
import type { PieceStructureDto } from "@/api/generated/openapi";
import { getMeterAtBar } from "@/service/metronomeUtils.ts";
import { formatDisplayBpm, toDisplayBpm } from "@/service/meterUtils.ts";
import {
  addFrac,
  barDurationFraction,
  durationToFraction,
  fracToNumber,
  gtFrac,
  scaleDurationByTuplet,
  tupletRatioFor,
  tupletSpanFraction,
  tupletWrittenTotalFraction,
  type Fraction,
} from "./fraction.ts";
import {
  computeBeamingGroups,
  decomposeRufTremoloGlyphs,
  findNextCountedNote,
  getBarGridOffsets,
  getGebundenerRufMode,
  getMeterChangeAtBarStart,
  getPositionedBarItems,
  getPositionedEvents,
  getTupletWrittenGridOffsets,
  tupletNeedsBrackets,
  type RufTremoloGlyph,
} from "./scoreUtils.ts";
import type {
  BaseDuration,
  Hand,
  PositionedEvent,
  PositionedTuplet,
  ScoreBar,
  ScoreEvent,
} from "./types.ts";
import type {
  BarsPerLineOption,
  DrawBrush,
  ToolMode,
} from "./NotePaletteToolbar.tsx";

interface ZuendstoffScoreCanvasProps {
  structure: PieceStructureDto;
  bars: ScoreBar[];
  toolMode: ToolMode;
  brush: DrawBrush;
  gridSubdivision: BaseDuration;
  showGridlines: boolean;
  barsPerLine: BarsPerLineOption;
  selectedEventId: string | null;
  activeBar: number | null;
  activeEventId: string | null;
  onSelectEvent: (barNumber: number, eventId: string | null) => void;
  onPlaceAtGrid: (barNumber: number, offset: Fraction, hand: Hand) => void;
  onPlaceTuplet: (barNumber: number, offset: Fraction, hand: Hand) => void;
  onPlaceInsideTuplet: (
    barNumber: number,
    tupletId: string,
    writtenOffset: Fraction,
    hand: Hand,
  ) => void;
}

const ROW_HEIGHT = 148;
const STAFF_Y = 66;
const NOTE_RX = 5.4;
const NOTE_RY = 4.6;
const NOTE_OFFSET_Y = 5.2;
const BEAM_BASE_Y = STAFF_Y + 40;
const BEAM_GAP = 4.8;
const BEAM_THICKNESS = 2.8;
const WHOLE_NOTE_PX = 420;
const BAR_LEFT_PAD_DEFAULT = 18;
const BAR_LEFT_PAD_METER = 44;
const BAR_RIGHT_PAD = 12;

interface BarLayout {
  bar: ScoreBar;
  numerator: number;
  denominator: number;
  showMeter: boolean;
  x: number;
  width: number;
  contentX: number;
  contentWidth: number;
  positioned: PositionedEvent[];
  tuplets: PositionedTuplet[];
}

interface RowLayout {
  rowIndex: number;
  totalWidth: number;
  bars: BarLayout[];
}

interface HoverPreview {
  barNumber: number;
  offset: Fraction; // actual bar-relative start offset
  span: Fraction; // actual bar-relative width
  hand: Hand;
  fits: boolean;
  insideTupletId?: string;
}

function renderRestGlyph(
  event: ScoreEvent,
  x: number,
  color: string,
  yOffset = 0,
) {
  const baseY = STAFF_Y + yOffset;
  const dotted = Boolean(event.dotted);
  const dot = dotted ? (
    <circle cx={x + 11} cy={baseY - 4} r={2} fill={color} />
  ) : null;

  switch (event.duration) {
    case 1:
      // Whole rest hangs below the staff line
      return (
        <g>
          <rect x={x - 6} y={baseY} width={12} height={5} fill={color} />
          {dot}
        </g>
      );
    case 2:
      // Half rest sits on top of the staff line
      return (
        <g>
          <rect x={x - 6} y={baseY - 5} width={12} height={5} fill={color} />
          {dot}
        </g>
      );
    case 4:
      // Quarter rest centered on line
      return (
        <g>
          <path
            d={`M ${x - 2} ${baseY - 12} L ${x + 3.5} ${baseY - 5} L ${x - 2.5} ${baseY + 1} L ${x + 3.5} ${baseY + 7} C ${x} ${baseY + 9}, ${x - 3} ${baseY + 11}, ${x + 1} ${baseY + 14}`}
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          {dot}
        </g>
      );
    case 8:
    case 16:
    case 32:
    case 64: {
      const flagCount =
        event.duration === 8
          ? 1
          : event.duration === 16
            ? 2
            : event.duration === 32
              ? 3
              : 4;
      const flagStepY = flagCount === 4 ? 4.4 : 5.2;
      const startY = flagCount === 4 ? baseY - 8 : baseY - 6;
      return (
        <g>
          <line
            x1={x + 3}
            y1={baseY - 10}
            x2={x - 3.5}
            y2={baseY + 14}
            stroke={color}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
          {Array.from({ length: flagCount }, (_, idx) => {
            const fy = startY + idx * flagStepY;
            const fx = x + 2 - idx * 1.3;
            return (
              <g key={idx}>
                <circle cx={fx - 4.5} cy={fy} r={2} fill={color} />
                <path
                  d={`M ${fx - 3.5} ${fy + 0.5} Q ${fx} ${fy + 2}, ${fx + 1} ${fy - 1}`}
                  stroke={color}
                  strokeWidth={1.4}
                  fill="none"
                />
              </g>
            );
          })}
          {dot}
        </g>
      );
    }
  }
}

function renderUnbeamedFlags(
  stemX: number,
  stemBottomY: number,
  duration: BaseDuration,
  color: string,
) {
  const count =
    duration === 8
      ? 1
      : duration === 16
        ? 2
        : duration === 32
          ? 3
          : duration === 64
            ? 4
            : 0;
  if (count === 0) return null;
  const stepY = count === 4 ? 5.2 : 6.5;

  return (
    <g>
      {Array.from({ length: count }, (_, idx) => {
        const y = stemBottomY - idx * stepY;
        return (
          <path
            key={idx}
            d={`M ${stemX} ${y} C ${stemX + 6} ${y - 2}, ${stemX + 10.5} ${y - 7}, ${stemX + 8.5} ${y - 12.5}`}
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
          />
        );
      })}
    </g>
  );
}

function renderTremoloSlashes(
  stemX: number,
  centerY: number,
  count: 1 | 2 | 3,
  color: string,
  small = false,
) {
  const halfW = small ? 4 : 5.5;
  const dy = small ? 3.4 : 4.4;
  const startY = centerY - ((count - 1) * dy) / 2;
  return (
    <g>
      {Array.from({ length: count }, (_, idx) => {
        const y = startY + idx * dy;
        return (
          <line
            key={idx}
            x1={stemX - halfW}
            y1={y + 2}
            x2={stemX + halfW}
            y2={y - 2}
            stroke={color}
            strokeWidth={small ? 1.5 : 1.9}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}

function renderRufGhostGlyph(
  gx: number,
  glyph: RufTremoloGlyph,
  color: string,
  withSchlepp: boolean,
  key: string,
) {
  const gy = glyph.hand === "right" ? STAFF_Y - 3.8 : STAFF_Y + 3.8;
  const gStemX = gx - 3.1;
  const gStemBottom = STAFF_Y + 23;
  const isHollow = glyph.duration === 1 || glyph.duration === 2;
  const hasStem = glyph.duration !== 1;
  const flagCount = glyph.duration === 16 ? 2 : glyph.duration === 8 ? 1 : 0;
  const schleppY1 = gy - 2.6;
  const schleppY2 = schleppY1 - 9;

  return (
    <g key={key}>
      <circle
        cx={gx}
        cy={gy}
        r={3.2}
        fill={isHollow ? "var(--color-card)" : color}
        stroke={color}
        strokeWidth={isHollow ? 1.5 : 0.4}
      />
      {withSchlepp && (
        <line
          x1={gx}
          y1={schleppY1}
          x2={gx}
          y2={schleppY2}
          stroke={color}
          strokeWidth={1.3}
          strokeLinecap="round"
        />
      )}
      {glyph.dotted && <circle cx={gx + 5.6} cy={gy} r={1.4} fill={color} />}
      {hasStem && (
        <line
          x1={gStemX}
          y1={gy}
          x2={gStemX}
          y2={gStemBottom}
          stroke={color}
          strokeWidth={1.3}
        />
      )}
      {hasStem &&
        Array.from({ length: flagCount }, (_, fIdx) => {
          const fy = gStemBottom - fIdx * 4.5;
          return (
            <path
              key={fIdx}
              d={`M ${gStemX} ${fy} C ${gStemX + 4} ${fy - 1.5}, ${gStemX + 6.5} ${fy - 5}, ${gStemX + 5} ${fy - 8}`}
              stroke={color}
              strokeWidth={1.4}
              fill="none"
            />
          );
        })}
      {renderTremoloSlashes(
        hasStem ? gStemX : gx,
        hasStem ? gy + (gStemBottom - gy) * 0.52 : STAFF_Y + 14,
        glyph.slashes,
        color,
        true,
      )}
    </g>
  );
}

function renderPlainBindebogen(
  x1: number,
  x2: number,
  color: string,
  key: string,
) {
  const baseY = STAFF_Y - 19;
  const midX = (x1 + x2) / 2;
  const peakY = baseY - 10;
  return (
    <path
      key={key}
      d={`M ${x1} ${baseY} Q ${midX} ${peakY}, ${x2} ${baseY}`}
      stroke={color}
      strokeWidth={1.4}
      fill="none"
      className="pointer-events-none"
    />
  );
}

function renderSingleGraceNote(
  gx: number,
  hand: Hand,
  color: string,
  key: string,
) {
  const gy = hand === "right" ? STAFF_Y - 3.8 : STAFF_Y + 3.8;
  const gStemX = gx - 3.1;
  const gStemBottom = STAFF_Y + 24;
  return (
    <g key={key}>
      <circle cx={gx} cy={gy} r={3.1} fill={color} />
      <line
        x1={gStemX}
        y1={gy}
        x2={gStemX}
        y2={gStemBottom}
        stroke={color}
        strokeWidth={1.3}
      />
      {/* Two flags (16th grace note) */}
      <path
        d={`M ${gStemX} ${gStemBottom} C ${gStemX + 4} ${gStemBottom - 1.5}, ${gStemX + 6.5} ${gStemBottom - 5}, ${gStemX + 5} ${gStemBottom - 8}`}
        stroke={color}
        strokeWidth={1.4}
        fill="none"
      />
      <path
        d={`M ${gStemX} ${gStemBottom - 4.5} C ${gStemX + 4} ${gStemBottom - 6}, ${gStemX + 6.5} ${gStemBottom - 9.5}, ${gStemX + 5} ${gStemBottom - 12.5}`}
        stroke={color}
        strokeWidth={1.4}
        fill="none"
      />
    </g>
  );
}

function renderDoubleGhostPack(
  gx1: number,
  gx2: number,
  hand1: Hand,
  hand2: Hand,
  beamCount: 2 | 3,
  color: string,
  key: string,
) {
  const gy1 = hand1 === "right" ? STAFF_Y - 3.8 : STAFF_Y + 3.8;
  const gy2 = hand2 === "right" ? STAFF_Y - 3.8 : STAFF_Y + 3.8;
  const s1 = gx1 - 3.1;
  const s2 = gx2 - 3.1;
  const bottomY = STAFF_Y + 25;
  const beamGap = 3.2;
  return (
    <g key={key}>
      <circle cx={gx1} cy={gy1} r={3.0} fill={color} />
      <circle cx={gx2} cy={gy2} r={3.0} fill={color} />
      <line
        x1={s1}
        y1={gy1}
        x2={s1}
        y2={bottomY}
        stroke={color}
        strokeWidth={1.25}
      />
      <line
        x1={s2}
        y1={gy2}
        x2={s2}
        y2={bottomY}
        stroke={color}
        strokeWidth={1.25}
      />
      {Array.from({ length: beamCount }, (_, idx) => {
        const y = bottomY - idx * beamGap;
        return (
          <line
            key={idx}
            x1={s1}
            y1={y}
            x2={s2}
            y2={y}
            stroke={color}
            strokeWidth={1.9}
          />
        );
      })}
    </g>
  );
}

function renderBindebogen(
  x1: number,
  x2: number,
  strokeCount: number,
  color: string,
  key: string,
) {
  const baseY = STAFF_Y - 22;
  const midX = (x1 + x2) / 2;
  const peakY = baseY - 14;
  return (
    <g key={key} className="pointer-events-none">
      <path
        d={`M ${x1} ${baseY} Q ${midX} ${peakY - 4}, ${x2} ${baseY}`}
        stroke={color}
        strokeWidth={1.5}
        fill="none"
      />
      <text
        x={midX}
        y={baseY - 1}
        textAnchor="middle"
        fontSize={10.5}
        fontWeight={600}
        fill={color}
      >
        {strokeCount}
      </text>
    </g>
  );
}

export default function ZuendstoffScoreCanvas({
  structure,
  bars,
  toolMode,
  brush,
  gridSubdivision,
  showGridlines,
  barsPerLine,
  selectedEventId,
  activeBar,
  activeEventId,
  onSelectEvent,
  onPlaceAtGrid,
  onPlaceTuplet,
  onPlaceInsideTuplet,
}: Readonly<ZuendstoffScoreCanvasProps>) {
  const [hoverPreview, setHoverPreview] = useState<HoverPreview | null>(null);
  const isDrawMode = toolMode === "draw";

  // Build rows based on configurable wrap setting
  const { rows, eventCoords } = useMemo(() => {
    const builtRows: RowLayout[] = [];
    const coords = new Map<
      string,
      { rowIndex: number; x: number; barNumber: number }
    >();

    const chunkSize =
      barsPerLine === "scroll" ? Math.max(1, bars.length) : Number(barsPerLine);

    for (let start = 0; start < bars.length; start += chunkSize) {
      const slice = bars.slice(start, start + chunkSize);
      const rowIndex = builtRows.length;
      let cursorX = 16;
      const rowBars: BarLayout[] = [];

      for (const bar of slice) {
        const meter = getMeterAtBar(bar.barNumber, structure.meterChanges);
        const showMeter =
          bar.barNumber === 1 ||
          Boolean(
            getMeterChangeAtBarStart(bar.barNumber, structure.meterChanges),
          );
        const barDurNum = fracToNumber(
          barDurationFraction(meter.numerator, meter.denominator),
        );
        const leftPad = showMeter ? BAR_LEFT_PAD_METER : BAR_LEFT_PAD_DEFAULT;
        const contentWidth = Math.max(
          140,
          Math.round(barDurNum * WHOLE_NOTE_PX),
        );
        const width = leftPad + contentWidth + BAR_RIGHT_PAD;
        const contentX = cursorX + leftPad;
        const { positioned, tuplets } = getPositionedBarItems(bar);

        for (const item of positioned) {
          const offsetRatio = fracToNumber(item.offset) / barDurNum;
          const x = contentX + offsetRatio * contentWidth + 8;
          coords.set(item.event.id, {
            rowIndex,
            x,
            barNumber: bar.barNumber,
          });
        }

        rowBars.push({
          bar,
          numerator: meter.numerator,
          denominator: meter.denominator,
          showMeter,
          x: cursorX,
          width,
          contentX,
          contentWidth,
          positioned,
          tuplets,
        });
        cursorX += width;
      }

      builtRows.push({
        rowIndex,
        totalWidth: cursorX + 20,
        bars: rowBars,
      });
    }

    return { rows: builtRows, eventCoords: coords };
  }, [bars, barsPerLine, structure.meterChanges]);

  const handleBarPointer = (
    e: MouseEvent<SVGRectElement>,
    barLayout: BarLayout,
    isClick: boolean,
  ) => {
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const relY = e.clientY - rect.top;
    const hand: Hand =
      relY <= (STAFF_Y / ROW_HEIGHT) * rect.height ? "right" : "left";

    const barDur = barDurationFraction(
      barLayout.numerator,
      barLayout.denominator,
    );
    const barDurNum = fracToNumber(barDur);

    // If Draw mode with no tuplet brush and pointer is inside an existing tuplet,
    // snap to the tuplet's inner proportional sub-grid (supports mixed durations).
    const hoveredTuplet =
      isDrawMode && brush.tuplet === null
        ? barLayout.tuplets.find((t) => {
            const tStart = fracToNumber(t.offset) / barDurNum;
            const tEnd = fracToNumber(t.endOffset) / barDurNum;
            return relX >= tStart && relX < tEnd;
          })
        : undefined;

    if (hoveredTuplet) {
      const tStart = fracToNumber(hoveredTuplet.offset) / barDurNum;
      const tWidth = fracToNumber(hoveredTuplet.duration) / barDurNum;
      const relInTuplet = Math.max(
        0,
        Math.min(1, (relX - tStart) / Math.max(0.0001, tWidth)),
      );
      const writtenOffsets = getTupletWrittenGridOffsets(
        hoveredTuplet.tuplet,
        gridSubdivision,
      );
      const totalWritten = tupletWrittenTotalFraction(
        hoveredTuplet.tuplet.ratio,
        hoveredTuplet.tuplet.unitDuration,
      );
      const totalWrittenNum = fracToNumber(totalWritten);

      let chosenWritten = writtenOffsets[0];
      for (let i = writtenOffsets.length - 1; i >= 0; i--) {
        if (
          fracToNumber(writtenOffsets[i]) / totalWrittenNum <=
          relInTuplet + 0.0001
        ) {
          chosenWritten = writtenOffsets[i];
          break;
        }
      }

      const writtenDur = durationToFraction(brush.duration, brush.dotted);
      const fits = !gtFrac(addFrac(chosenWritten, writtenDur), totalWritten);
      const scaledOffset = addFrac(
        hoveredTuplet.offset,
        scaleDurationByTuplet(chosenWritten, hoveredTuplet.tuplet.ratio),
      );
      const scaledSpan = scaleDurationByTuplet(
        writtenDur,
        hoveredTuplet.tuplet.ratio,
      );

      if (isClick) {
        onPlaceInsideTuplet(
          barLayout.bar.barNumber,
          hoveredTuplet.tuplet.id,
          chosenWritten,
          hand,
        );
      } else {
        setHoverPreview({
          barNumber: barLayout.bar.barNumber,
          offset: scaledOffset,
          span: scaledSpan,
          hand,
          fits,
          insideTupletId: hoveredTuplet.tuplet.id,
        });
      }
      return;
    }

    const offsets = getBarGridOffsets(
      barLayout.numerator,
      barLayout.denominator,
      gridSubdivision,
    );

    let chosenOffset = offsets[0];
    for (let i = offsets.length - 1; i >= 0; i--) {
      if (fracToNumber(offsets[i]) / barDurNum <= relX + 0.0001) {
        chosenOffset = offsets[i];
        break;
      }
    }

    const newDur =
      brush.tuplet !== null
        ? tupletSpanFraction(tupletRatioFor(brush.tuplet), brush.duration)
        : durationToFraction(brush.duration, brush.dotted);
    const fits = !gtFrac(addFrac(chosenOffset, newDur), barDur);

    if (isClick) {
      if (isDrawMode) {
        if (brush.tuplet !== null) {
          onPlaceTuplet(barLayout.bar.barNumber, chosenOffset, hand);
        } else {
          onPlaceAtGrid(barLayout.bar.barNumber, chosenOffset, hand);
        }
      } else {
        onSelectEvent(barLayout.bar.barNumber, null);
      }
    } else if (isDrawMode) {
      setHoverPreview({
        barNumber: barLayout.bar.barNumber,
        offset: chosenOffset,
        span: newDur,
        hand,
        fits,
      });
    } else if (hoverPreview !== null) {
      setHoverPreview(null);
    }
  };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto rounded-lg border border-border bg-card p-3"
      onMouseLeave={() => {
        setHoverPreview(null);
      }}
    >
      {rows.map((row) => (
        <div
          key={row.rowIndex}
          className={
            barsPerLine === "scroll" ? "w-max" : "w-full overflow-x-auto"
          }
        >
          <svg
            width={row.totalWidth}
            height={ROW_HEIGHT}
            viewBox={`0 0 ${row.totalWidth} ${ROW_HEIGHT}`}
            className="block select-none"
          >
            {/* Main single staff line across row */}
            {row.bars.length > 0 && (
              <line
                x1={row.bars[0].x}
                y1={STAFF_Y}
                x2={
                  row.bars[row.bars.length - 1].x +
                  row.bars[row.bars.length - 1].width
                }
                y2={STAFF_Y}
                stroke="currentColor"
                strokeWidth={1.6}
                className="text-foreground"
              />
            )}

            {row.bars.map((barLayout, idxInRow) => {
              const {
                bar,
                numerator,
                denominator,
                x,
                width,
                contentX,
                contentWidth,
                positioned,
                tuplets,
              } = barLayout;
              const barDur = barDurationFraction(numerator, denominator);
              const barDurNum = fracToNumber(barDur);
              const gridOffsets = getBarGridOffsets(
                numerator,
                denominator,
                gridSubdivision,
              );
              const beamingGroups = computeBeamingGroups(
                positioned,
                numerator,
                denominator,
              );
              const beamedIndices = new Set(
                beamingGroups.flatMap((g) => g.eventIndices),
              );
              const beamedRestIndices = new Set<number>();
              for (const g of beamingGroups) {
                const primary = g.segments.find((s) => s.beamLevel === 1);
                if (!primary) continue;
                for (
                  let idx = primary.fromIndex;
                  idx <= primary.toIndex;
                  idx++
                ) {
                  if (positioned.at(idx)?.event.type === "rest") {
                    beamedRestIndices.add(idx);
                  }
                }
              }

              const isActiveBar = activeBar === bar.barNumber;
              const isLastBarOverall = bar.barNumber === structure.totalBars;
              const startsRepeat = structure.repeatRules.some(
                (r) => r.startBar === bar.barNumber,
              );
              const endsRepeat = structure.repeatRules.some(
                (r) => r.endBar === bar.barNumber,
              );
              const tempoAtBar = structure.tempoEvents.find(
                (te) => te.startBar === bar.barNumber,
              );
              const voltaAtBar = structure.repeatRules
                .flatMap((r) => r.voltas ?? [])
                .find((v) => v.startBar === bar.barNumber);

              const previewInBar =
                hoverPreview?.barNumber === bar.barNumber ? hoverPreview : null;

              return (
                <g key={bar.barNumber} data-score-bar={bar.barNumber}>
                  {/* Active bar playback highlight */}
                  {isActiveBar && (
                    <rect
                      x={x}
                      y={8}
                      width={width}
                      height={ROW_HEIGHT - 16}
                      rx={4}
                      className="fill-primary/8"
                    />
                  )}

                  {/* Bar number */}
                  <text
                    x={x + 4}
                    y={16}
                    fontSize={10}
                    className="fill-muted-foreground font-mono"
                  >
                    {bar.barNumber}
                  </text>

                  {/* Tempo label */}
                  {tempoAtBar && (
                    <text
                      x={contentX}
                      y={16}
                      fontSize={10.5}
                      fontWeight={600}
                      className="fill-foreground"
                    >
                      {tempoAtBar.type === "SET"
                        ? `♩ = ${formatDisplayBpm(
                            toDisplayBpm(
                              tempoAtBar.targetBpm,
                              denominator,
                              getMeterAtBar(
                                bar.barNumber,
                                structure.meterChanges,
                              ).bpmDisplayUnit,
                            ),
                          )}`
                        : (tempoAtBar.label ?? "accel.")}
                    </text>
                  )}

                  {/* Volta bracket label */}
                  {voltaAtBar && (
                    <g className="text-foreground">
                      <path
                        d={`M ${x + 2} 30 L ${x + 2} 22 L ${x + width - 4} 22`}
                        stroke="currentColor"
                        strokeWidth={1.2}
                        fill="none"
                      />
                      <text
                        x={x + 6}
                        y={32}
                        fontSize={9.5}
                        fontWeight={600}
                        fill="currentColor"
                      >
                        {voltaAtBar.passes.map((p) => `${p}.`).join(", ")}
                      </text>
                    </g>
                  )}

                  {/* Left barline (or repeat start) */}
                  {idxInRow === 0 && (
                    <line
                      x1={x}
                      y1={STAFF_Y - 12}
                      x2={x}
                      y2={STAFF_Y + 12}
                      stroke="currentColor"
                      strokeWidth={1.6}
                      className="text-foreground"
                    />
                  )}
                  {startsRepeat && (
                    <g className="text-foreground">
                      <line
                        x1={x + 2}
                        y1={STAFF_Y - 12}
                        x2={x + 2}
                        y2={STAFF_Y + 12}
                        stroke="currentColor"
                        strokeWidth={3}
                      />
                      <line
                        x1={x + 6.5}
                        y1={STAFF_Y - 12}
                        x2={x + 6.5}
                        y2={STAFF_Y + 12}
                        stroke="currentColor"
                        strokeWidth={1.2}
                      />
                      <circle
                        cx={x + 10.5}
                        cy={STAFF_Y - 4}
                        r={1.6}
                        fill="currentColor"
                      />
                      <circle
                        cx={x + 10.5}
                        cy={STAFF_Y + 4}
                        r={1.6}
                        fill="currentColor"
                      />
                    </g>
                  )}

                  {/* Time signature */}
                  {barLayout.showMeter && (
                    <g className="fill-foreground font-serif">
                      <text
                        x={x + 22}
                        y={STAFF_Y - 3}
                        textAnchor="middle"
                        fontSize={16}
                        fontWeight={700}
                      >
                        {numerator}
                      </text>
                      <text
                        x={x + 22}
                        y={STAFF_Y + 15}
                        textAnchor="middle"
                        fontSize={16}
                        fontWeight={700}
                      >
                        {denominator}
                      </text>
                    </g>
                  )}

                  {/* Toggleable proportional gridlines */}
                  {showGridlines &&
                    gridOffsets.map((off) => {
                      const gx =
                        contentX +
                        (fracToNumber(off) / barDurNum) * contentWidth;
                      const isBeatBoundary =
                        (off.num * denominator) % off.den === 0;
                      return (
                        <line
                          key={`${off.num}/${off.den}`}
                          x1={gx}
                          y1={28}
                          x2={gx}
                          y2={ROW_HEIGHT - 22}
                          stroke="currentColor"
                          strokeWidth={isBeatBoundary ? 1 : 0.75}
                          strokeDasharray={isBeatBoundary ? "3 3" : "1 3"}
                          className={
                            isBeatBoundary
                              ? "text-muted-foreground/40"
                              : "text-muted-foreground/20"
                          }
                        />
                      );
                    })}

                  {/* Inner proportional sub-gridlines for existing tuplets */}
                  {showGridlines &&
                    tuplets.map((pt) => {
                      const writtenOffsets = getTupletWrittenGridOffsets(
                        pt.tuplet,
                        gridSubdivision,
                      );
                      return (
                        <g key={`tuplet-grid-${pt.tuplet.id}`}>
                          {writtenOffsets.map((wOff) => {
                            const actualOff = addFrac(
                              pt.offset,
                              scaleDurationByTuplet(wOff, pt.tuplet.ratio),
                            );
                            const gx =
                              contentX +
                              (fracToNumber(actualOff) / barDurNum) *
                                contentWidth;
                            return (
                              <line
                                key={`${wOff.num}/${wOff.den}`}
                                x1={gx}
                                y1={32}
                                x2={gx}
                                y2={ROW_HEIGHT - 24}
                                stroke="currentColor"
                                strokeWidth={0.85}
                                strokeDasharray="2 2"
                                className="text-primary/35"
                              />
                            );
                          })}
                        </g>
                      );
                    })}

                  {/* Interactive grid hit-target */}
                  <rect
                    x={contentX}
                    y={16}
                    width={contentWidth}
                    height={ROW_HEIGHT - 28}
                    fill="transparent"
                    className={
                      isDrawMode ? "cursor-crosshair" : "cursor-default"
                    }
                    onMouseMove={(e) => {
                      handleBarPointer(e, barLayout, false);
                    }}
                    onClick={(e) => {
                      handleBarPointer(e, barLayout, true);
                    }}
                  />

                  {/* Hover placement ghost preview (Draw mode only) */}
                  {isDrawMode &&
                    previewInBar &&
                    (() => {
                      const px =
                        contentX +
                        (fracToNumber(previewInBar.offset) / barDurNum) *
                          contentWidth;
                      const pw = Math.min(
                        contentX + contentWidth - px,
                        (fracToNumber(previewInBar.span) / barDurNum) *
                          contentWidth,
                      );
                      const py =
                        brush.entryMode === "rest"
                          ? STAFF_Y
                          : previewInBar.hand === "right"
                            ? STAFF_Y - NOTE_OFFSET_Y
                            : STAFF_Y + NOTE_OFFSET_Y;
                      const badgeParts: string[] = [];
                      if (brush.tuplet !== null) {
                        badgeParts.push(`[${brush.tuplet}]`);
                      }
                      if (brush.entryMode === "note") {
                        if (brush.ornament?.kind === "schlepp") {
                          badgeParts.push("|");
                        } else if (brush.ornament?.kind === "double") {
                          badgeParts.push("♪");
                        }
                        if (brush.uncountedRufCount !== null) {
                          badgeParts.push(`(${brush.uncountedRufCount})`);
                        }
                        if (brush.countedRufCount !== null) {
                          badgeParts.push(`${brush.countedRufCount}→`);
                        }
                        if (brush.ghostBeforeKind === "vorschlag") {
                          badgeParts.push("v");
                        } else if (brush.ghostBeforeKind === "double-before") {
                          badgeParts.push("2→");
                        }
                        if (brush.ghostAfterKind === "nachschlag") {
                          badgeParts.push("n");
                        } else if (brush.ghostAfterKind === "double-between") {
                          badgeParts.push("·2·");
                        } else if (
                          brush.ghostAfterKind === "double-after-opposing"
                        ) {
                          badgeParts.push("→2");
                        }
                      }
                      return (
                        <g className="pointer-events-none">
                          <rect
                            x={px}
                            y={26}
                            width={Math.max(8, pw)}
                            height={ROW_HEIGHT - 42}
                            rx={3}
                            className={
                              previewInBar.fits
                                ? "fill-primary/12 stroke-primary/40"
                                : "fill-destructive/15 stroke-destructive/50"
                            }
                            strokeWidth={1}
                          />
                          {previewInBar.fits && brush.entryMode === "note" && (
                            <circle
                              cx={px + 8}
                              cy={py}
                              r={NOTE_RY}
                              className="fill-primary/45"
                            />
                          )}
                          {previewInBar.fits && badgeParts.length > 0 && (
                            <text
                              x={px + 8}
                              y={38}
                              textAnchor="middle"
                              fontSize={9.5}
                              fontWeight={600}
                              className="fill-primary"
                            >
                              {badgeParts.join(" ")}
                            </text>
                          )}
                        </g>
                      );
                    })()}

                  {/* Beaming bars (Notenpakete) */}
                  {beamingGroups.map((group) => (
                    <g
                      key={group.eventIndices.join("-")}
                      className="text-foreground"
                    >
                      {group.segments.map((seg) => {
                        const fromEv = positioned[seg.fromIndex].event;
                        const toEv = positioned[seg.toIndex].event;
                        const fromCoord = eventCoords.get(fromEv.id);
                        const toCoord = eventCoords.get(toEv.id);
                        if (!fromCoord || !toCoord) return null;
                        const x1 = fromCoord.x - NOTE_RX + 0.8;
                        const x2 = toCoord.x - NOTE_RX + 0.8;
                        const y = BEAM_BASE_Y - (seg.beamLevel - 1) * BEAM_GAP;
                        return (
                          <line
                            key={`${seg.fromIndex}-${seg.toIndex}-${seg.beamLevel}`}
                            x1={x1}
                            y1={y}
                            x2={x2}
                            y2={y}
                            stroke="currentColor"
                            strokeWidth={BEAM_THICKNESS}
                          />
                        );
                      })}
                      {group.stubs.map((stub) => {
                        const ev = positioned[stub.eventIndex].event;
                        const coord = eventCoords.get(ev.id);
                        if (!coord) return null;
                        const sx = coord.x - NOTE_RX + 0.8;
                        const y = BEAM_BASE_Y - (stub.beamLevel - 1) * BEAM_GAP;
                        const x2 = stub.direction === "right" ? sx + 9 : sx - 9;
                        return (
                          <line
                            key={`${stub.eventIndex}-${stub.beamLevel}-${stub.direction}`}
                            x1={sx}
                            y1={y}
                            x2={x2}
                            y2={y}
                            stroke="currentColor"
                            strokeWidth={BEAM_THICKNESS}
                          />
                        );
                      })}
                    </g>
                  ))}

                  {/* Notes & Rests */}
                  {positioned.map((item) => {
                    const { event, index } = item;
                    const coord = eventCoords.get(event.id);
                    const ex = coord ? coord.x : contentX + 8;
                    const proportionalWidth =
                      (fracToNumber(item.duration) / barDurNum) * contentWidth;
                    const isSelected = selectedEventId === event.id;
                    const isPlaying = activeEventId === event.id;
                    const color = isPlaying
                      ? "var(--color-primary)"
                      : isSelected
                        ? "var(--color-primary)"
                        : "currentColor";

                    if (event.type === "rest") {
                      const isInBeamedPackage = beamedRestIndices.has(index);
                      const restYOffset = isInBeamedPackage ? 14 : 0;
                      return (
                        <g
                          key={event.id}
                          data-event-id={event.id}
                          className={
                            isDrawMode
                              ? "pointer-events-none text-foreground"
                              : "cursor-pointer text-foreground"
                          }
                          onClick={(e) => {
                            if (isDrawMode) return;
                            e.stopPropagation();
                            onSelectEvent(bar.barNumber, event.id);
                          }}
                        >
                          {isSelected && (
                            <rect
                              x={ex - 8}
                              y={STAFF_Y + restYOffset - 18}
                              width={Math.max(18, proportionalWidth - 2)}
                              height={36}
                              rx={4}
                              className="fill-primary/12 stroke-primary/60"
                              strokeWidth={1}
                            />
                          )}
                          {renderRestGlyph(event, ex, color, restYOffset)}
                        </g>
                      );
                    }

                    const hand: Hand = event.hand ?? "right";
                    const noteY =
                      hand === "right"
                        ? STAFF_Y - NOTE_OFFSET_Y
                        : STAFF_Y + NOTE_OFFSET_Y;
                    const isHollow =
                      event.duration === 1 || event.duration === 2;
                    const hasStem = event.duration !== 1;
                    const isBeamed = beamedIndices.has(index);
                    const stemX = ex - NOTE_RX + 0.8;
                    const stemBottomY = BEAM_BASE_Y;

                    // Counted-start Ruf resolution (same-bar or cross-bar)
                    const countedRuf = event.countedRufToNext;
                    const nextTarget = countedRuf
                      ? findNextCountedNote(bars, bar.barNumber, index)
                      : null;
                    const nextCoord = nextTarget
                      ? eventCoords.get(nextTarget.event.id)
                      : null;

                    return (
                      <g
                        key={event.id}
                        data-event-id={event.id}
                        className={
                          isDrawMode
                            ? "pointer-events-none text-foreground"
                            : "cursor-pointer text-foreground"
                        }
                        onClick={(e) => {
                          if (isDrawMode) return;
                          e.stopPropagation();
                          onSelectEvent(bar.barNumber, event.id);
                        }}
                      >
                        {/* Proportional duration span highlight when selected/playing */}
                        {(isSelected || isPlaying) && (
                          <rect
                            x={ex - 7}
                            y={26}
                            width={Math.max(16, proportionalWidth - 2)}
                            height={ROW_HEIGHT - 42}
                            rx={4}
                            className={
                              isPlaying
                                ? "fill-primary/18"
                                : "fill-primary/10 stroke-primary/60"
                            }
                            strokeWidth={isSelected ? 1 : 0}
                          />
                        )}

                        {/* Uncounted ghost note(s) BEFORE this note */}
                        {event.ghostBefore?.kind === "vorschlag" && (
                          <g>
                            {renderSingleGraceNote(
                              ex - 16,
                              event.ghostBefore.hand,
                              color,
                              `ghost-before-${event.id}`,
                            )}
                            {renderPlainBindebogen(
                              ex - 16,
                              ex,
                              color,
                              `ghost-before-slur-${event.id}`,
                            )}
                          </g>
                        )}
                        {event.ghostBefore?.kind === "double-before" &&
                          (() => {
                            const opp: Hand =
                              hand === "right" ? "left" : "right";
                            const gx1 = ex - 25;
                            const gx2 = ex - 15;
                            return (
                              <g>
                                {renderDoubleGhostPack(
                                  gx1,
                                  gx2,
                                  opp,
                                  opp,
                                  3,
                                  color,
                                  `ghost-before-pack-${event.id}`,
                                )}
                                {renderPlainBindebogen(
                                  gx1,
                                  ex,
                                  color,
                                  `ghost-before-slur-${event.id}`,
                                )}
                              </g>
                            );
                          })()}

                        {/* Uncounted ghost note(s) AFTER this note */}
                        {event.ghostAfter?.kind === "nachschlag" && (
                          <g>
                            {renderSingleGraceNote(
                              ex + 16,
                              event.ghostAfter.hand,
                              color,
                              `ghost-after-${event.id}`,
                            )}
                            {renderPlainBindebogen(
                              ex,
                              ex + 16,
                              color,
                              `ghost-after-slur-${event.id}`,
                            )}
                          </g>
                        )}
                        {event.ghostAfter?.kind === "double-between" &&
                          renderDoubleGhostPack(
                            ex + 15,
                            ex + 25,
                            event.ghostAfter.hand,
                            event.ghostAfter.hand,
                            3,
                            color,
                            `ghost-after-between-${event.id}`,
                          )}
                        {event.ghostAfter?.kind === "double-after-opposing" &&
                          (() => {
                            const opp: Hand =
                              hand === "right" ? "left" : "right";
                            const gx1 = ex + 15;
                            const gx2 = ex + 25;
                            return (
                              <g>
                                {renderDoubleGhostPack(
                                  gx1,
                                  gx2,
                                  opp,
                                  hand,
                                  3,
                                  color,
                                  `ghost-after-opposing-${event.id}`,
                                )}
                                {renderPlainBindebogen(
                                  ex,
                                  gx2,
                                  color,
                                  `ghost-after-slur-${event.id}`,
                                )}
                              </g>
                            );
                          })()}

                        {/* Uncounted-start Ruf (Auftakt-Ruf: double-hit start with Schlepp) */}
                        {event.uncountedRufBefore &&
                          (() => {
                            const ruf = event.uncountedRufBefore;
                            const glyphs = decomposeRufTremoloGlyphs(
                              ruf.strokeCount,
                              ruf.startHand,
                            );
                            const stepX = 14;
                            const firstGx =
                              ex - 20 - (glyphs.length - 1) * stepX;
                            return (
                              <g>
                                {glyphs.map((glyph, gIdx) =>
                                  renderRufGhostGlyph(
                                    firstGx + gIdx * stepX,
                                    glyph,
                                    color,
                                    gIdx === 0,
                                    `uncounted-ruf-glyph-${event.id}-${glyph.duration}-${glyph.strokes}`,
                                  ),
                                )}
                                {renderBindebogen(
                                  firstGx,
                                  ex,
                                  ruf.strokeCount,
                                  color,
                                  `uncounted-ruf-${event.id}`,
                                )}
                              </g>
                            );
                          })()}

                        {/* Stem (always downward from left edge of notehead) */}
                        {hasStem && (
                          <line
                            x1={stemX}
                            y1={noteY}
                            x2={stemX}
                            y2={stemBottomY}
                            stroke={color}
                            strokeWidth={1.65}
                            strokeLinecap="round"
                          />
                        )}

                        {/* Unbeamed flags */}
                        {hasStem &&
                          !isBeamed &&
                          renderUnbeamedFlags(
                            stemX,
                            stemBottomY,
                            event.duration,
                            color,
                          )}

                        {/* Gebundener Ruf: single-Einschlag (ghost tremolo after Einschlag) vs double-Einschlag (tremolo on Einschlag itself) */}
                        {countedRuf &&
                          (() => {
                            const endHand: Hand =
                              nextTarget?.event.hand ?? hand;
                            const mode = getGebundenerRufMode(
                              countedRuf.strokeCount,
                              hand,
                              endHand,
                            );
                            const isDoubleEinschlag =
                              mode === "double-einschlag";
                            const ghostStartHand: Hand =
                              hand === "right" ? "left" : "right";
                            const ghostGlyphs = isDoubleEinschlag
                              ? []
                              : decomposeRufTremoloGlyphs(
                                  countedRuf.strokeCount,
                                  ghostStartHand,
                                );
                            const firstGhostX = ex + 18;
                            const slurStartX = isDoubleEinschlag
                              ? ex
                              : firstGhostX;
                            const doubleSlashes: 1 | 2 | 3 =
                              event.duration === 16
                                ? 1
                                : event.duration === 8
                                  ? 2
                                  : 3;

                            return (
                              <g>
                                {isDoubleEinschlag &&
                                  renderTremoloSlashes(
                                    hasStem ? stemX : ex,
                                    hasStem ? STAFF_Y + 20 : STAFF_Y + 18,
                                    doubleSlashes,
                                    color,
                                  )}
                                {ghostGlyphs.map((glyph, gIdx) =>
                                  renderRufGhostGlyph(
                                    firstGhostX + gIdx * 15,
                                    glyph,
                                    color,
                                    false,
                                    `counted-ruf-glyph-${event.id}-${glyph.duration}-${glyph.strokes}`,
                                  ),
                                )}
                                {nextCoord?.rowIndex === row.rowIndex &&
                                  renderBindebogen(
                                    slurStartX,
                                    nextCoord.x,
                                    countedRuf.strokeCount,
                                    color,
                                    `counted-ruf-${event.id}`,
                                  )}
                                {nextCoord &&
                                  nextCoord.rowIndex !== row.rowIndex && (
                                    <g className="pointer-events-none">
                                      <path
                                        d={`M ${slurStartX} ${STAFF_Y - 22} Q ${(slurStartX + x + width) / 2} ${STAFF_Y - 38}, ${x + width} ${STAFF_Y - 28}`}
                                        stroke={color}
                                        strokeWidth={1.5}
                                        fill="none"
                                      />
                                      <text
                                        x={(slurStartX + x + width) / 2}
                                        y={STAFF_Y - 23}
                                        textAnchor="middle"
                                        fontSize={10.5}
                                        fontWeight={600}
                                        fill={color}
                                      >
                                        {countedRuf.strokeCount}
                                      </text>
                                    </g>
                                  )}
                                {!nextCoord && (
                                  <text
                                    x={slurStartX + 8}
                                    y={STAFF_Y - 24}
                                    fontSize={10}
                                    className="fill-destructive font-semibold"
                                  >
                                    {countedRuf.strokeCount}?
                                  </text>
                                )}
                              </g>
                            );
                          })()}

                        {/* Notehead */}
                        <ellipse
                          cx={ex}
                          cy={noteY}
                          rx={NOTE_RX}
                          ry={NOTE_RY}
                          fill={isHollow ? "var(--color-card)" : color}
                          stroke={color}
                          strokeWidth={isHollow ? 2.1 : 0.6}
                        />

                        {/* Augmentation dot */}
                        {event.dotted && (
                          <circle
                            cx={ex + NOTE_RX + 4.2}
                            cy={noteY}
                            r={2}
                            fill={color}
                          />
                        )}

                        {/* Schlepp (vertical line of fixed length starting at the notehead) */}
                        {event.ornament?.kind === "schlepp" &&
                          (() => {
                            const y1 = noteY - NOTE_RY + 1;
                            const y2 = y1 - 13;
                            return (
                              <line
                                x1={ex}
                                y1={y1}
                                x2={ex}
                                y2={y2}
                                stroke={color}
                                strokeWidth={1.7}
                                strokeLinecap="round"
                              />
                            );
                          })()}

                        {/* Doublé (flag of fixed length starting at the notehead) */}
                        {event.ornament?.kind === "double" &&
                          (() => {
                            const y1 = noteY - NOTE_RY + 1;
                            const y2 = y1 - 14;
                            return (
                              <g>
                                <line
                                  x1={ex}
                                  y1={y1}
                                  x2={ex}
                                  y2={y2}
                                  stroke={color}
                                  strokeWidth={1.7}
                                  strokeLinecap="round"
                                />
                                <path
                                  d={`M ${ex} ${y2} C ${ex + 4.5} ${y2 + 1.5}, ${ex + 7} ${y2 + 5}, ${ex + 5.5} ${y2 + 8.5}`}
                                  stroke={color}
                                  strokeWidth={1.7}
                                  strokeLinecap="round"
                                  fill="none"
                                />
                              </g>
                            );
                          })()}
                      </g>
                    );
                  })}

                  {/* Tuplet numbers & KlaKom Anhang Abb. 3 angled Begrenzungsstriche */}
                  {tuplets.map((pt) => {
                    const firstEv = positioned.at(pt.startFlatIndex)?.event;
                    const lastEv = positioned.at(pt.endFlatIndex)?.event;
                    const firstCoord = firstEv
                      ? eventCoords.get(firstEv.id)
                      : undefined;
                    const lastCoord = lastEv
                      ? eventCoords.get(lastEv.id)
                      : undefined;
                    const leftX = firstCoord
                      ? firstCoord.x - NOTE_RX + 0.8
                      : contentX +
                        (fracToNumber(pt.offset) / barDurNum) * contentWidth;
                    const rightX = lastCoord
                      ? lastCoord.x - NOTE_RX + 0.8
                      : contentX +
                        (fracToNumber(pt.endOffset) / barDurNum) * contentWidth;
                    const midX = (leftX + rightX) / 2;
                    const numY = BEAM_BASE_Y + 14;
                    const showBrackets = tupletNeedsBrackets(
                      pt,
                      beamingGroups,
                      positioned,
                    );
                    return (
                      <g
                        key={`tuplet-label-${pt.tuplet.id}`}
                        className="pointer-events-none text-foreground"
                      >
                        <text
                          x={midX}
                          y={numY}
                          textAnchor="middle"
                          fontSize={11}
                          fontWeight={700}
                          fill="currentColor"
                        >
                          {pt.tuplet.ratio.actual}
                        </text>
                        {showBrackets && (
                          <>
                            {/* Left angled Begrenzungsstrich (\) */}
                            <line
                              x1={Math.max(leftX, midX - 16)}
                              y1={numY - 7}
                              x2={midX - 7}
                              y2={numY - 1}
                              stroke="currentColor"
                              strokeWidth={1.3}
                              strokeLinecap="round"
                            />
                            {/* Right angled Begrenzungsstrich (/) */}
                            <line
                              x1={midX + 7}
                              y1={numY - 1}
                              x2={Math.min(
                                Math.max(rightX, midX + 16),
                                midX + 16,
                              )}
                              y2={numY - 7}
                              stroke="currentColor"
                              strokeWidth={1.3}
                              strokeLinecap="round"
                            />
                          </>
                        )}
                      </g>
                    );
                  })}

                  {/* Incoming cross-row Ruf slur if an earlier bar on a previous row connects to a note in this bar */}
                  {idxInRow === 0 &&
                    bar.barNumber > 1 &&
                    (() => {
                      const firstNoteInBar = positioned.find(
                        (p) => p.event.type === "note",
                      )?.event;
                      if (!firstNoteInBar) return null;
                      // Walk backward across previous bars to find the most recent counted note
                      let prevNote: ScoreEvent | null = null;
                      for (let bNum = bar.barNumber - 1; bNum >= 1; bNum--) {
                        const pb = bars.find((b) => b.barNumber === bNum);
                        if (!pb) continue;
                        const pbPositioned = getPositionedEvents(pb);
                        for (let i = pbPositioned.length - 1; i >= 0; i--) {
                          if (pbPositioned[i].event.type === "note") {
                            prevNote = pbPositioned[i].event;
                            break;
                          }
                        }
                        if (prevNote) break;
                      }
                      if (prevNote?.countedRufToNext) {
                        const firstCoord = eventCoords.get(firstNoteInBar.id);
                        if (firstCoord) {
                          return (
                            <path
                              d={`M ${x} ${STAFF_Y - 28} Q ${(x + firstCoord.x) / 2} ${STAFF_Y - 36}, ${firstCoord.x} ${STAFF_Y - 22}`}
                              stroke="currentColor"
                              strokeWidth={1.5}
                              fill="none"
                              className="text-foreground pointer-events-none"
                            />
                          );
                        }
                      }
                      return null;
                    })()}

                  {/* Right barline (normal, repeat end, or final double barline) */}
                  {endsRepeat ? (
                    <g className="text-foreground">
                      <circle
                        cx={x + width - 10.5}
                        cy={STAFF_Y - 4}
                        r={1.6}
                        fill="currentColor"
                      />
                      <circle
                        cx={x + width - 10.5}
                        cy={STAFF_Y + 4}
                        r={1.6}
                        fill="currentColor"
                      />
                      <line
                        x1={x + width - 6.5}
                        y1={STAFF_Y - 12}
                        x2={x + width - 6.5}
                        y2={STAFF_Y + 12}
                        stroke="currentColor"
                        strokeWidth={1.2}
                      />
                      <line
                        x1={x + width - 2}
                        y1={STAFF_Y - 12}
                        x2={x + width - 2}
                        y2={STAFF_Y + 12}
                        stroke="currentColor"
                        strokeWidth={3}
                      />
                    </g>
                  ) : isLastBarOverall ? (
                    <g className="text-foreground">
                      <line
                        x1={x + width - 5.5}
                        y1={STAFF_Y - 12}
                        x2={x + width - 5.5}
                        y2={STAFF_Y + 12}
                        stroke="currentColor"
                        strokeWidth={1.2}
                      />
                      <line
                        x1={x + width - 1.5}
                        y1={STAFF_Y - 12}
                        x2={x + width - 1.5}
                        y2={STAFF_Y + 12}
                        stroke="currentColor"
                        strokeWidth={3}
                      />
                    </g>
                  ) : (
                    <line
                      x1={x + width}
                      y1={STAFF_Y - 12}
                      x2={x + width}
                      y2={STAFF_Y + 12}
                      stroke="currentColor"
                      strokeWidth={1.5}
                      className="text-foreground"
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      ))}
    </div>
  );
}
