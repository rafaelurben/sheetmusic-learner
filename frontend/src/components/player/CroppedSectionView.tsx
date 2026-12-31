/*
 * (C) 2026. - Rafael Urben
 */
import type { ScoreSheetDto, SectionDto } from "@/api/generated/openapi";
import type { PlayerSectionState } from "@/interfaces/player/playerSectionState.ts";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { FlagIcon, PauseIcon, RepeatIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/shadcn/lib/utils.ts";
import {
  computeCropViewportLayout,
  computeOverlayRectPct,
  mergeSectionBounds,
} from "@/components/player/sectionCropUtils.ts";
import type { ImageDimensions } from "@/components/player/usePreloadScoreSheets.ts";

export type SectionSlotContent =
  | { kind: "section"; section: SectionDto; scoreSheet: ScoreSheetDto }
  | { kind: "end-of-piece" }
  | { kind: "missing-sheet"; section: SectionDto };

interface CroppedSectionViewProps {
  slot: SectionSlotContent;
  secondarySection?: SectionDto;
  slotPosition: "top" | "bottom";
  isActive: boolean;
  sectionHighlightingEnabled: boolean;
  sectionPlaybackState: PlayerSectionState | null;
  willRepeat: boolean;
  willPauseAfter: boolean;
  sheetDimensions: Record<string, ImageDimensions>;
  onSheetDimensionsLoaded: (
    scoreSheetId: string,
    width: number,
    height: number,
  ) => void;
}

export default function CroppedSectionView({
  slot,
  secondarySection,
  slotPosition,
  isActive,
  sectionHighlightingEnabled,
  sectionPlaybackState,
  willRepeat,
  willPauseAfter,
  sheetDimensions,
  onSheetDimensionsLoaded,
}: Readonly<CroppedSectionViewProps>) {
  const { t } = useTranslation("player");
  const containerRef = useRef<HTMLDivElement>(null);
  const [slotSize, setSlotSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    const updateSize = (width: number, height: number) => {
      setSlotSize((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    };

    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      updateSize(rect.width, rect.height);
    }

    if (typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries.at(0);
      if (!entry) return;
      updateSize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  if (slot.kind === "end-of-piece") {
    return (
      <div
        ref={containerRef}
        data-slot={slotPosition}
        data-active="false"
        data-slot-kind="end-of-piece"
        className="flex h-full w-full min-h-0 min-w-0 items-center justify-center rounded-lg border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground"
      >
        <div className="flex items-center gap-2">
          <FlagIcon className="size-4" />
          <span>{t("sheetDisplay.endOfPiece")}</span>
        </div>
      </div>
    );
  }

  if (slot.kind === "missing-sheet") {
    return (
      <div
        ref={containerRef}
        data-slot={slotPosition}
        data-active="false"
        data-slot-kind="missing-sheet"
        data-section-id={slot.section.id}
        className="flex h-full w-full min-h-0 min-w-0 items-center justify-center rounded-lg border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground"
      >
        <div className="text-center">
          <div className="font-medium text-foreground">{slot.section.name}</div>
          <div>{t("sheetDisplay.missingScoreSheet")}</div>
        </div>
      </div>
    );
  }

  const { section, scoreSheet } = slot;
  const cropTarget = secondarySection
    ? mergeSectionBounds(section, secondarySection)
    : section;
  const naturalDims = sheetDimensions[scoreSheet.id] as
    ImageDimensions | undefined;
  const layout = naturalDims
    ? computeCropViewportLayout(
        slotSize.width,
        slotSize.height,
        naturalDims.width,
        naturalDims.height,
        cropTarget,
      )
    : null;
  const primaryHighlight = layout
    ? computeOverlayRectPct(section, layout)
    : null;
  const secondaryHighlight =
    layout && secondarySection
      ? computeOverlayRectPct(secondarySection, layout)
      : null;

  const progressBarStyle: CSSProperties | undefined =
    isActive && sectionPlaybackState
      ? ({
          "--section-progress-duration": `${String(sectionPlaybackState.durationMs)}ms`,
          "--section-progress-delay": `${String(sectionPlaybackState.initialDelayMs)}ms`,
        } as CSSProperties & Record<string, string>)
      : undefined;

  const showCues = isActive && (willRepeat || willPauseAfter);

  const cueBadges = showCues ? (
    <div className="pointer-events-none absolute bottom-1 right-1 flex items-center gap-1">
      {willRepeat && (
        <div
          data-cue="repeat"
          className="flex items-center justify-center rounded bg-section-highlight/90 p-1 text-section-highlight-foreground shadow-sm"
          title={t("sheetDisplay.sectionWillRepeat")}
        >
          <RepeatIcon className="size-3" />
        </div>
      )}
      {willPauseAfter && (
        <div
          data-cue="pause"
          className="flex items-center justify-center rounded bg-amber-500/90 p-1 text-white shadow-sm"
          title={t("sheetDisplay.sectionWillPause")}
        >
          <PauseIcon className="size-3" />
        </div>
      )}
    </div>
  ) : null;

  return (
    <div
      ref={containerRef}
      data-slot={slotPosition}
      data-active={String(isActive)}
      data-slot-kind="section"
      data-section-id={section.id}
      data-secondary-section-id={secondarySection?.id}
      className="flex h-full w-full min-h-0 min-w-0 items-center justify-center"
    >
      {layout ? (
        <div
          style={{
            width: layout.viewportWidth,
            height: layout.viewportHeight,
          }}
          className={cn(
            "relative overflow-hidden rounded-lg border bg-muted transition-opacity duration-200",
            isActive
              ? "border-section-highlight/60 shadow-sm opacity-100"
              : "border-border opacity-70",
          )}
        >
          <img
            src={scoreSheet.imageUrl}
            alt={scoreSheet.title}
            draggable={false}
            style={{
              width: layout.imgWidth,
              height: layout.imgHeight,
              left: layout.imgLeft,
              top: layout.imgTop,
              maxWidth: "none",
              maxHeight: "none",
            }}
            className="pointer-events-none absolute select-none"
            onLoad={(event) => {
              onSheetDimensionsLoaded(
                scoreSheet.id,
                event.currentTarget.naturalWidth,
                event.currentTarget.naturalHeight,
              );
            }}
          />

          <div
            className={cn(
              "pointer-events-none absolute top-1 left-1 z-10 flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium shadow-sm",
              isActive
                ? "bg-section-highlight/90 text-section-highlight-foreground"
                : "bg-background/85 text-muted-foreground border border-border/60",
            )}
          >
            <span>
              {isActive
                ? t("sheetDisplay.currentBadge")
                : t("sheetDisplay.nextBadge")}
            </span>
            <span className="opacity-75">·</span>
            <span className="max-w-36 truncate">{section.name}</span>
            {secondarySection && (
              <>
                <span className="opacity-75">→</span>
                <span className="max-w-36 truncate">
                  {secondarySection.name}
                </span>
              </>
            )}
          </div>

          {sectionHighlightingEnabled && primaryHighlight && (
            <div
              id={isActive ? "section-highlight" : undefined}
              data-highlight={isActive ? "current" : "next"}
              className={cn(
                "pointer-events-none absolute overflow-hidden rounded-md border-2",
                isActive
                  ? "border-section-highlight bg-section-highlight/10 shadow-sm"
                  : "border-dashed border-section-highlight/60 bg-section-highlight/5",
              )}
              style={{
                left: `${String(primaryHighlight.leftPct)}%`,
                top: `${String(primaryHighlight.topPct)}%`,
                width: `${String(primaryHighlight.widthPct)}%`,
                height: `${String(primaryHighlight.heightPct)}%`,
              }}
            >
              {isActive && progressBarStyle && (
                <div
                  key={`${section.id}-${String(sectionPlaybackState?.startTimeMs ?? 0)}`}
                  className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-section-highlight/30"
                >
                  <div
                    className="section-progress-fill h-full w-full bg-section-highlight-foreground/90"
                    style={progressBarStyle}
                  />
                </div>
              )}
              {cueBadges}
            </div>
          )}

          {sectionHighlightingEnabled && secondaryHighlight && (
            <div
              data-highlight="next"
              className="pointer-events-none absolute overflow-hidden rounded-md border-2 border-dashed border-section-highlight/60 bg-section-highlight/5"
              style={{
                left: `${String(secondaryHighlight.leftPct)}%`,
                top: `${String(secondaryHighlight.topPct)}%`,
                width: `${String(secondaryHighlight.widthPct)}%`,
                height: `${String(secondaryHighlight.heightPct)}%`,
              }}
            />
          )}

          {isActive && !sectionHighlightingEnabled && cueBadges}
        </div>
      ) : (
        <div
          className={cn(
            "relative inline-flex max-h-full max-w-full overflow-hidden rounded-lg border bg-muted",
            isActive ? "opacity-100" : "opacity-70",
          )}
        >
          <img
            src={scoreSheet.imageUrl}
            alt={scoreSheet.title}
            className="max-h-full max-w-full object-contain"
            onLoad={(event) => {
              onSheetDimensionsLoaded(
                scoreSheet.id,
                event.currentTarget.naturalWidth,
                event.currentTarget.naturalHeight,
              );
            }}
          />
          {cueBadges}
        </div>
      )}
    </div>
  );
}
