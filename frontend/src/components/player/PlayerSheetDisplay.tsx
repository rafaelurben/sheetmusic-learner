/*
 * (C) 2026. - Rafael Urben
 */
import type { PieceDto } from "@/api/generated/openapi";
import type { PlayerSectionState } from "@/interfaces/player/playerSectionState.ts";
import { useSorted } from "@/service/hooks.ts";
import { type CSSProperties, useRef, useState } from "react";
import { PauseIcon, RepeatIcon } from "lucide-react";
import { useMainStore } from "@/zustand/mainStore.ts";
import { useTranslation } from "react-i18next";
import CroppedSectionView, {
  type SectionSlotContent,
} from "@/components/player/CroppedSectionView.tsx";
import { usePreloadScoreSheets } from "@/components/player/usePreloadScoreSheets.ts";

interface PlayerSheetDisplayProps {
  piece: PieceDto;
  currentSectionId?: string;
  nextSectionId?: string;
  willRepeat?: boolean;
  willPauseAfter?: boolean;
  sectionPlaybackState: PlayerSectionState | null;
}

interface AlternatingSlotState {
  pieceId: string;
  lastCurrentId: string | null;
  activeSlot: "top" | "bottom";
  inactiveSectionId: string | null;
}

const toPercent = (value: number) => String(value * 100) + "%";

export default function PlayerSheetDisplay({
  piece,
  currentSectionId,
  nextSectionId,
  willRepeat = false,
  willPauseAfter = false,
  sectionPlaybackState,
}: Readonly<PlayerSheetDisplayProps>) {
  const { t } = useTranslation("player");
  const sortedSections = useSorted(piece.structure.sections);
  const sortedScoreSheets = useSorted(piece.scoreSheets);

  const sectionHighlightingEnabled = useMainStore(
    (state) => state.sectionHighlightingEnabled,
  );
  const sheetDisplayMode = useMainStore((state) => state.sheetDisplayMode);

  const { dimensionsById, registerDimensions } =
    usePreloadScoreSheets(sortedScoreSheets);

  const currentSection = sortedSections.find(
    (section) => section.id === currentSectionId,
  );
  const effectiveNextSectionId =
    nextSectionId && nextSectionId !== currentSection?.id
      ? nextSectionId
      : undefined;
  const nextSection = effectiveNextSectionId
    ? sortedSections.find((section) => section.id === effectiveNextSectionId)
    : undefined;

  const currentScoreSheet = currentSection?.scoreSheetId
    ? sortedScoreSheets.find(
        (scoreSheet) => scoreSheet.id === currentSection.scoreSheetId,
      )
    : undefined;
  const nextScoreSheet = nextSection?.scoreSheetId
    ? sortedScoreSheets.find(
        (scoreSheet) => scoreSheet.id === nextSection.scoreSheetId,
      )
    : undefined;

  const [alternatingState, setAlternatingState] =
    useState<AlternatingSlotState>({
      pieceId: piece.id,
      lastCurrentId: currentSection?.id ?? null,
      activeSlot: "top",
      inactiveSectionId: nextSection?.id ?? null,
    });

  const resolvedCurrentId = currentSection?.id ?? null;
  const resolvedNextId = nextSection?.id ?? null;

  if (
    alternatingState.pieceId !== piece.id ||
    alternatingState.lastCurrentId !== resolvedCurrentId ||
    alternatingState.inactiveSectionId !== resolvedNextId
  ) {
    let nextActiveSlot: "top" | "bottom" = alternatingState.activeSlot;
    if (alternatingState.pieceId !== piece.id) {
      nextActiveSlot = "top";
    } else if (alternatingState.lastCurrentId !== resolvedCurrentId) {
      if (
        resolvedCurrentId !== null &&
        resolvedCurrentId === alternatingState.inactiveSectionId
      ) {
        nextActiveSlot =
          alternatingState.activeSlot === "top" ? "bottom" : "top";
      } else {
        nextActiveSlot = "top";
      }
    }

    setAlternatingState({
      pieceId: piece.id,
      lastCurrentId: resolvedCurrentId,
      activeSlot: nextActiveSlot,
      inactiveSectionId: resolvedNextId,
    });
  }

  const displayedScoreSheet = currentScoreSheet ?? sortedScoreSheets[0];
  const highlightedSection =
    currentSection && currentSection.scoreSheetId === currentScoreSheet?.id
      ? currentSection
      : undefined;
  const nextHighlightedSection =
    nextSection?.scoreSheetId === displayedScoreSheet.id &&
    nextSection.id !== highlightedSection?.id
      ? nextSection
      : undefined;

  const progressBarStyle: CSSProperties | undefined = sectionPlaybackState
    ? ({
        "--section-progress-duration": `${String(sectionPlaybackState.durationMs)}ms`,
        "--section-progress-delay": `${String(sectionPlaybackState.initialDelayMs)}ms`,
      } as CSSProperties & Record<string, string>)
    : undefined;

  const imageRef = useRef<HTMLImageElement>(null);
  const [aspectRatio, setAspectRatio] = useState(1);
  const updateAspectRatio = () => {
    if (imageRef.current) {
      setAspectRatio(
        imageRef.current.naturalWidth / imageRef.current.naturalHeight,
      );
      registerDimensions(
        displayedScoreSheet.id,
        imageRef.current.naturalWidth,
        imageRef.current.naturalHeight,
      );
    }
  };

  if (sortedScoreSheets.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div className="text-center text-muted-foreground">
          {t("sheetDisplay.noScoreSheets")}
        </div>
      </div>
    );
  }

  const canUseFocusedView =
    sheetDisplayMode !== "full" &&
    currentSection !== undefined &&
    currentScoreSheet !== undefined;

  if (canUseFocusedView) {
    const currentSlot: SectionSlotContent = {
      kind: "section",
      section: currentSection,
      scoreSheet: currentScoreSheet,
    };

    const currentSectionIndex = sortedSections.findIndex(
      (section) => section.id === currentSection.id,
    );
    const isNextImmediatelyFollowing =
      currentSectionIndex >= 0 &&
      nextSection !== undefined &&
      sortedSections.at(currentSectionIndex + 1)?.id === nextSection.id;
    const isMergedStackedView =
      sheetDisplayMode === "stacked" &&
      isNextImmediatelyFollowing &&
      nextScoreSheet?.id === currentScoreSheet.id;
    const isSingleStackedEndView =
      sheetDisplayMode === "stacked" && nextSection === undefined;

    if (isMergedStackedView || isSingleStackedEndView) {
      return (
        <div
          data-display-mode="stacked"
          data-layout={isMergedStackedView ? "merged" : "single"}
          className="flex min-h-0 min-w-0 flex-1"
        >
          <CroppedSectionView
            slot={currentSlot}
            secondarySection={isMergedStackedView ? nextSection : undefined}
            slotPosition="top"
            isActive={true}
            sectionHighlightingEnabled={sectionHighlightingEnabled}
            sectionPlaybackState={sectionPlaybackState}
            willRepeat={willRepeat}
            willPauseAfter={willPauseAfter}
            sheetDimensions={dimensionsById}
            onSheetDimensionsLoaded={registerDimensions}
          />
        </div>
      );
    }

    let nextSlot: SectionSlotContent;
    if (!nextSection) {
      nextSlot = { kind: "end-of-piece" };
    } else if (!nextScoreSheet) {
      nextSlot = { kind: "missing-sheet", section: nextSection };
    } else {
      nextSlot = {
        kind: "section",
        section: nextSection,
        scoreSheet: nextScoreSheet,
      };
    }

    const activeSlotPosition: "top" | "bottom" =
      sheetDisplayMode === "alternating" ? alternatingState.activeSlot : "top";
    const topSlot = activeSlotPosition === "top" ? currentSlot : nextSlot;
    const bottomSlot = activeSlotPosition === "bottom" ? currentSlot : nextSlot;

    return (
      <div
        data-display-mode={sheetDisplayMode}
        data-layout="split"
        className="grid min-h-0 min-w-0 flex-1 grid-rows-2 gap-3"
      >
        <CroppedSectionView
          slot={topSlot}
          slotPosition="top"
          isActive={activeSlotPosition === "top"}
          sectionHighlightingEnabled={sectionHighlightingEnabled}
          sectionPlaybackState={
            activeSlotPosition === "top" ? sectionPlaybackState : null
          }
          willRepeat={willRepeat}
          willPauseAfter={willPauseAfter}
          sheetDimensions={dimensionsById}
          onSheetDimensionsLoaded={registerDimensions}
        />
        <CroppedSectionView
          slot={bottomSlot}
          slotPosition="bottom"
          isActive={activeSlotPosition === "bottom"}
          sectionHighlightingEnabled={sectionHighlightingEnabled}
          sectionPlaybackState={
            activeSlotPosition === "bottom" ? sectionPlaybackState : null
          }
          willRepeat={willRepeat}
          willPauseAfter={willPauseAfter}
          sheetDimensions={dimensionsById}
          onSheetDimensionsLoaded={registerDimensions}
        />
      </div>
    );
  }

  return (
    <div
      data-display-mode="full"
      className="flex min-h-0 flex-1 items-center justify-center"
    >
      <div
        style={{
          aspectRatio: aspectRatio,
        }}
        className="relative inline-block max-w-full max-h-full"
      >
        <img
          ref={imageRef}
          src={displayedScoreSheet.imageUrl}
          alt={displayedScoreSheet.title}
          className="max-h-full max-w-full rounded-lg border bg-muted"
          onLoad={updateAspectRatio}
        />

        {sectionHighlightingEnabled && nextHighlightedSection && (
          <div
            data-highlight="next"
            className="pointer-events-none absolute overflow-hidden rounded-md border-2 border-dashed border-section-highlight/60 bg-section-highlight/5"
            style={{
              left: toPercent(nextHighlightedSection.posX1),
              top: toPercent(nextHighlightedSection.posY1),
              width: toPercent(
                nextHighlightedSection.posX2 - nextHighlightedSection.posX1,
              ),
              height: toPercent(
                nextHighlightedSection.posY2 - nextHighlightedSection.posY1,
              ),
            }}
          />
        )}

        {sectionHighlightingEnabled && highlightedSection && (
          <div
            id="section-highlight"
            className="pointer-events-none absolute overflow-hidden rounded-md border-2 border-section-highlight bg-section-highlight/10 shadow-sm"
            style={{
              left: toPercent(highlightedSection.posX1),
              top: toPercent(highlightedSection.posY1),
              width: toPercent(
                highlightedSection.posX2 - highlightedSection.posX1,
              ),
              height: toPercent(
                highlightedSection.posY2 - highlightedSection.posY1,
              ),
            }}
          >
            {progressBarStyle && (
              /* NOTE: key is required to restart animation on section change and repeat. */
              <div
                key={`${currentSectionId}-${String(sectionPlaybackState?.startTimeMs ?? 0)}`}
                className="overflow-hidden absolute inset-x-0 bottom-0 h-1 bg-section-highlight/30"
              >
                <div
                  className="section-progress-fill h-full w-full bg-section-highlight-foreground/90"
                  style={progressBarStyle}
                />
              </div>
            )}
            {(willRepeat || willPauseAfter) && (
              <div className="absolute bottom-1 right-1 flex items-center gap-0.5">
                {willRepeat && (
                  <div
                    data-cue="repeat"
                    className="flex items-center justify-center rounded bg-section-highlight/90 p-0.5 text-section-highlight-foreground shadow-sm"
                    title={t("sheetDisplay.sectionWillRepeat")}
                  >
                    <RepeatIcon className="size-2" />
                  </div>
                )}
                {willPauseAfter && (
                  <div
                    data-cue="pause"
                    className="flex items-center justify-center rounded bg-amber-500/90 p-0.5 text-white shadow-sm"
                    title={t("sheetDisplay.sectionWillPause")}
                  >
                    <PauseIcon className="size-2" />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
