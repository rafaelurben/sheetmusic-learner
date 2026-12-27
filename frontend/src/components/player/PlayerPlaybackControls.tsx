/*
 * (C) 2026. - Rafael Urben
 */
import {
  ActivityIcon,
  ChevronFirstIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EyeIcon,
  HighlighterIcon,
  Maximize2Icon,
  MetronomeIcon,
  Minimize2Icon,
  PauseIcon,
  PlayIcon,
  RabbitIcon,
  SlidersHorizontalIcon,
  TimerIcon,
} from "lucide-react";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import { Switch } from "@/shadcn/components/ui/switch.tsx";
import { useMainStore } from "@/zustand/mainStore.ts";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/shadcn/components/ui/popover.tsx";
import { Slider } from "@/shadcn/components/ui/slider.tsx";
import type { SectionDto } from "@/api/generated/openapi";
import { useEffect } from "react";

interface PlayerPlaybackControlsProps {
  playing: boolean;
  readonly?: boolean;
  tempoMultiplier: number;
  countIn: boolean;
  sections: SectionDto[];
  currentSection: SectionDto | undefined;
  onPlay: () => void;
  onPause: () => void;
  onTempoMultiplierChange: (nextTempoMultiplier: number) => void;
  onCountInChange: (nextCountIn: boolean) => void;
  onSectionChange: (nextSectionPosition: number) => void;
  onFullscreenToggle: () => void;
  isFullScreen: boolean;
  allowFullScreen: boolean;
}

export default function PlayerPlaybackControls({
  playing,
  readonly = false,
  tempoMultiplier,
  countIn,
  sections,
  currentSection,
  allowFullScreen,
  isFullScreen,
  onPlay,
  onPause,
  onTempoMultiplierChange,
  onCountInChange,
  onSectionChange,
  onFullscreenToggle,
}: Readonly<PlayerPlaybackControlsProps>) {
  const showMetronome = useMainStore((s) => s.showMetronome);
  const setShowMetronome = useMainStore((s) => s.setShowMetronome);
  const showTimeline = useMainStore((s) => s.showTimeline);
  const setShowTimeline = useMainStore((s) => s.setShowTimeline);
  const sectionHighlightingEnabled = useMainStore(
    (s) => s.sectionHighlightingEnabled,
  );
  const setSectionHighlightingEnabled = useMainStore(
    (s) => s.setSectionHighlightingEnabled,
  );
  const lastSection = sections.at(-1);

  let sectionPositionText = "No sections available!";
  if (lastSection && currentSection) {
    sectionPositionText = `Section ${String(currentSection.position + 1)} of ${String(lastSection.position + 1)} (${currentSection.name})`;
  } else if (lastSection) {
    sectionPositionText = "Unknown section";
  }
  const isPreviousDisabled = !currentSection || currentSection.position == 0;
  const isNextDisabled =
    !currentSection ||
    !lastSection ||
    currentSection.position == lastSection.position;

  // Keyboard controls
  useEffect(() => {
    if (readonly) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLButtonElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        // Don't interfere with typing in input fields or navigation
        return;
      }

      switch (event.key) {
        case "p":
        case " ":
          event.preventDefault();
          if (playing) {
            onPause();
          } else {
            onPlay();
          }
          break;
        case "ArrowLeft":
          if (!isPreviousDisabled) {
            onSectionChange(currentSection.position - 1);
          }
          break;
        case "ArrowRight":
          if (!isNextDisabled) {
            onSectionChange(currentSection.position + 1);
          }
          break;
        case "r":
          onSectionChange(0);
          break;
        case "f":
          if (allowFullScreen) {
            onFullscreenToggle();
          }
          break;
      }
    };

    globalThis.addEventListener("keydown", handleKeyDown);
    return () => {
      globalThis.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    allowFullScreen,
    currentSection,
    isNextDisabled,
    isPreviousDisabled,
    onFullscreenToggle,
    onPause,
    onPlay,
    onSectionChange,
    playing,
    readonly,
  ]);

  return (
    <div className="grid [grid-template-areas:'section_section''btnleft_btnright'] lg:[grid-template-areas:'btnleft_section_btnright'] items-center gap-3">
      <div className="[grid-area:btnleft] flex items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          disabled={
            readonly || !currentSection || currentSection.position === 0
          }
          onClick={() => {
            if (currentSection) onSectionChange(0);
          }}
        >
          <ChevronFirstIcon />
        </Button>

        <Button
          variant="outline"
          size="icon"
          disabled={readonly || isPreviousDisabled}
          onClick={() => {
            if (currentSection) onSectionChange(currentSection.position - 1);
          }}
        >
          <ChevronLeftIcon />
        </Button>

        <Button
          variant="outline"
          size="icon"
          onClick={playing ? onPause : onPlay}
          disabled={readonly}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </Button>
      </div>

      <div className="[grid-area:section] text-center text-sm text-muted-foreground">
        {sectionPositionText}
      </div>

      <div className="[grid-area:btnright] flex items-center gap-3 justify-end">
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label="Open playback options"
            >
              <SlidersHorizontalIcon />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80">
            <PopoverHeader>
              <PopoverTitle>Playback options</PopoverTitle>
              <PopoverDescription>Readonly during playback.</PopoverDescription>
            </PopoverHeader>

            <div className="mt-4 flex flex-col gap-3">
              <Label className="text-sm font-medium">
                <RabbitIcon size="1rem" />
                Speed
                <div className="text-right text-sm text-muted-foreground">
                  {tempoMultiplier.toFixed(2)}x
                </div>
              </Label>
              <Slider
                value={[tempoMultiplier]}
                onValueChange={(value) => {
                  onTempoMultiplierChange(value[0]);
                }}
                min={0.1}
                max={4}
                step={0.01}
                disabled={playing || readonly}
                className="w-full"
              />
              <div className="flex items-center justify-between">
                <Label
                  className="text-sm font-medium flex items-center gap-2"
                  htmlFor="playback-count-in"
                >
                  <TimerIcon size="1rem" />
                  Count in
                </Label>
                <Switch
                  id="playback-count-in"
                  checked={countIn}
                  onCheckedChange={onCountInChange}
                  disabled={playing || readonly}
                />
              </div>
            </div>
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label="Open display options"
            >
              <EyeIcon />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80">
            <PopoverHeader>
              <PopoverTitle>Display options</PopoverTitle>
            </PopoverHeader>

            <div className="mt-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <Label
                  className="text-sm font-medium flex items-center gap-2"
                  htmlFor="display-show-metronome"
                >
                  <MetronomeIcon size="1rem" /> Show metronome
                </Label>
                <Switch
                  id="display-show-metronome"
                  checked={showMetronome}
                  onCheckedChange={setShowMetronome}
                />
              </div>

              <div className="flex items-center justify-between">
                <Label
                  className="text-sm font-medium flex items-center gap-2"
                  htmlFor="display-section-highlighting"
                >
                  <HighlighterIcon size="1rem" /> Highlight current section
                </Label>
                <Switch
                  id="display-section-highlighting"
                  checked={sectionHighlightingEnabled}
                  onCheckedChange={setSectionHighlightingEnabled}
                />
              </div>

              <div className="flex items-center justify-between">
                <Label
                  className="text-sm font-medium flex items-center gap-2"
                  htmlFor="display-show-timeline"
                >
                  <ActivityIcon size="1rem" /> Show timeline
                </Label>
                <Switch
                  id="display-show-timeline"
                  checked={showTimeline}
                  onCheckedChange={setShowTimeline}
                />
              </div>
            </div>
          </PopoverContent>
        </Popover>

        {allowFullScreen && (
          <Button
            variant="outline"
            size="icon"
            aria-label="Open player in full screen"
            onClick={onFullscreenToggle}
          >
            {isFullScreen ? <Minimize2Icon /> : <Maximize2Icon />}
          </Button>
        )}

        <Button
          variant="outline"
          size="icon"
          disabled={readonly || isNextDisabled}
          onClick={() => {
            if (currentSection) onSectionChange(currentSection.position + 1);
          }}
        >
          <ChevronRightIcon />
        </Button>
      </div>
    </div>
  );
}
