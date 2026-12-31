/*
 * (C) 2026. - Rafael Urben
 */
import {
  ActivityIcon,
  ChevronFirstIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EyeIcon,
  HashIcon,
  HighlighterIcon,
  LayoutPanelTopIcon,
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
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Kbd } from "@/shadcn/components/ui/kbd.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shadcn/components/ui/select.tsx";
import { Switch } from "@/shadcn/components/ui/switch.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shadcn/components/ui/tooltip.tsx";
import { type SheetDisplayMode, useMainStore } from "@/zustand/mainStore.ts";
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
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type SubmitEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useKeyboardShortcuts } from "@/service/shortcuts/useKeyboardShortcuts.ts";
import { cn } from "@/shadcn/lib/utils.ts";

const MIN_TEMPO = 0.1;
const MAX_TEMPO = 4;
const TEMPO_STEP = 0.05;

type ActivePopover = "playback" | "display" | "jumpBar" | "jumpSection" | null;

interface PlayerPlaybackControlsProps {
  playing: boolean;
  readonly?: boolean;
  tempoMultiplier: number;
  countIn: boolean;
  sections: SectionDto[];
  currentSection: SectionDto | undefined;
  currentBar: number;
  totalBars: number;
  onPlay: () => void;
  onPause: () => void;
  onTempoMultiplierChange: (nextTempoMultiplier: number) => void;
  onCountInChange: (nextCountIn: boolean) => void;
  onSectionChange: (nextSectionPosition: number) => void;
  onBarChange: (nextBar: number) => void;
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
  currentBar,
  totalBars,
  allowFullScreen,
  isFullScreen,
  onPlay,
  onPause,
  onTempoMultiplierChange,
  onCountInChange,
  onSectionChange,
  onBarChange,
  onFullscreenToggle,
}: Readonly<PlayerPlaybackControlsProps>) {
  const { t } = useTranslation("player");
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
  const sheetDisplayMode = useMainStore((s) => s.sheetDisplayMode);
  const setSheetDisplayMode = useMainStore((s) => s.setSheetDisplayMode);
  const shortcutGuideOpen = useMainStore((s) => s.shortcutGuideOpen);

  const [activePopover, setActivePopover] = useState<ActivePopover>(null);
  const [barInput, setBarInput] = useState(String(currentBar));
  const [highlightedSectionIndex, setHighlightedSectionIndex] = useState(0);
  const barInputRef = useRef<HTMLInputElement>(null);
  const sectionListRef = useRef<HTMLDivElement>(null);

  const lastSection = sections.at(-1);

  let sectionPositionText = t("controls.noSections");
  if (lastSection && currentSection) {
    sectionPositionText = t("controls.sectionPosition", {
      current: currentSection.position + 1,
      total: lastSection.position + 1,
      name: currentSection.name,
    });
  } else if (lastSection) {
    sectionPositionText = t("controls.unknownSection");
  }

  const isPreviousDisabled = !currentSection || currentSection.position == 0;
  const isNextDisabled =
    !currentSection ||
    !lastSection ||
    currentSection.position == lastSection.position;
  const canJumpBar = !readonly && totalBars > 0;
  const canJumpSection = !readonly && sections.length > 0;
  const isRestartDisabled = readonly || totalBars <= 0 || currentBar <= 1;

  const openJumpBar = useCallback(() => {
    if (!canJumpBar) return;
    setBarInput(String(currentBar));
    setActivePopover((prev) => (prev === "jumpBar" ? null : "jumpBar"));
  }, [canJumpBar, currentBar]);

  const openJumpSection = useCallback(() => {
    if (!canJumpSection) return;
    const currentIdx = currentSection
      ? sections.findIndex((s) => s.id === currentSection.id)
      : 0;
    setHighlightedSectionIndex(currentIdx >= 0 ? currentIdx : 0);
    setActivePopover((prev) => (prev === "jumpSection" ? null : "jumpSection"));
  }, [canJumpSection, currentSection, sections]);

  const togglePopover = useCallback(
    (popover: Exclude<ActivePopover, null>) => {
      if (popover === "jumpBar") {
        openJumpBar();
        return;
      }
      if (popover === "jumpSection") {
        openJumpSection();
        return;
      }
      setActivePopover((prev) => (prev === popover ? null : popover));
    },
    [openJumpBar, openJumpSection],
  );

  useEffect(() => {
    if (activePopover === "jumpBar") {
      requestAnimationFrame(() => {
        barInputRef.current?.focus();
        barInputRef.current?.select();
      });
    } else if (activePopover === "jumpSection") {
      requestAnimationFrame(() => {
        sectionListRef.current?.focus();
      });
    }
  }, [activePopover]);

  const handleJumpBarSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number.parseInt(barInput, 10);
    if (Number.isNaN(parsed) || totalBars <= 0) {
      return;
    }
    const clamped = Math.min(totalBars, Math.max(1, parsed));
    onBarChange(clamped);
    setActivePopover(null);
  };

  const handleSectionListKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>,
  ) => {
    if (sections.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedSectionIndex((idx) => (idx + 1) % sections.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedSectionIndex(
        (idx) => (idx - 1 + sections.length) % sections.length,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = sections.at(highlightedSectionIndex);
      if (target) {
        onSectionChange(target.position);
        setActivePopover(null);
      }
    }
  };

  const adjustTempo = useCallback(
    (delta: number) => {
      if (readonly || playing) return;
      const next = Math.min(
        MAX_TEMPO,
        Math.max(MIN_TEMPO, Math.round((tempoMultiplier + delta) * 100) / 100),
      );
      onTempoMultiplierChange(next);
    },
    [onTempoMultiplierChange, playing, readonly, tempoMultiplier],
  );

  useKeyboardShortcuts(
    [
      // Playback controls (editor / control mode only)
      {
        keys: ["p", " "],
        enabled: !readonly,
        onTrigger: () => {
          if (playing) {
            onPause();
          } else {
            onPlay();
          }
        },
      },
      {
        keys: ["j", "ArrowLeft"],
        enabled: !readonly && !isPreviousDisabled,
        onTrigger: () => {
          if (currentSection) {
            onSectionChange(currentSection.position - 1);
          }
        },
      },
      {
        keys: ["l", "ArrowRight"],
        enabled: !readonly && !isNextDisabled,
        onTrigger: () => {
          if (currentSection) {
            onSectionChange(currentSection.position + 1);
          }
        },
      },
      {
        keys: [","],
        enabled: !readonly && totalBars > 0,
        onTrigger: () => {
          if (currentBar > 1) {
            onBarChange(currentBar - 1);
          }
        },
      },
      {
        keys: ["."],
        enabled: !readonly && totalBars > 0,
        onTrigger: () => {
          if (currentBar < totalBars) {
            onBarChange(currentBar + 1);
          }
        },
      },
      {
        keys: ["r"],
        enabled: !readonly && totalBars > 0,
        onTrigger: () => {
          onBarChange(1);
        },
      },
      {
        keys: ["b"],
        enabled: canJumpBar,
        onTrigger: () => {
          togglePopover("jumpBar");
        },
      },
      {
        keys: ["s"],
        enabled: canJumpSection,
        onTrigger: () => {
          togglePopover("jumpSection");
        },
      },
      {
        keys: ["[", "-"],
        enabled: !readonly && !playing,
        onTrigger: () => {
          adjustTempo(-TEMPO_STEP);
        },
      },
      {
        keys: ["]", "+"],
        enabled: !readonly && !playing,
        onTrigger: () => {
          adjustTempo(TEMPO_STEP);
        },
      },
      {
        keys: ["0"],
        enabled: !readonly && !playing,
        onTrigger: () => {
          onTempoMultiplierChange(1);
        },
      },

      // View & options (always available, including read-only room viewers)
      {
        keys: ["d"],
        onTrigger: () => {
          togglePopover("display");
        },
      },
      {
        keys: ["o"],
        onTrigger: () => {
          togglePopover("playback");
        },
      },
      {
        keys: ["f"],
        enabled: allowFullScreen,
        onTrigger: () => {
          onFullscreenToggle();
        },
      },
      {
        keys: ["m"],
        onTrigger: () => {
          setShowMetronome(!showMetronome);
        },
      },
      {
        keys: ["t"],
        onTrigger: () => {
          setShowTimeline(!showTimeline);
        },
      },
      {
        keys: ["h"],
        onTrigger: () => {
          setSectionHighlightingEnabled(!sectionHighlightingEnabled);
        },
      },
    ],
    { enabled: !shortcutGuideOpen },
  );

  return (
    <div className="grid [grid-template-areas:'section_section''btnleft_btnright'] lg:[grid-template-areas:'btnleft_section_btnright'] items-center gap-3">
      <div className="[grid-area:btnleft] flex items-center gap-3">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label={t("controls.restart")}
              disabled={isRestartDisabled}
              onClick={() => {
                onBarChange(1);
              }}
            >
              <ChevronFirstIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent className="flex items-center gap-2">
            <span>{t("controls.restart")}</span>
            <Kbd>R</Kbd>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label={t("controls.previousSection")}
              disabled={readonly || isPreviousDisabled}
              onClick={() => {
                if (currentSection)
                  onSectionChange(currentSection.position - 1);
              }}
            >
              <ChevronLeftIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent className="flex items-center gap-2">
            <span>{t("controls.previousSection")}</span>
            <Kbd>J</Kbd>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label={playing ? t("controls.pause") : t("controls.play")}
              onClick={playing ? onPause : onPlay}
              disabled={readonly}
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
            </Button>
          </TooltipTrigger>
          <TooltipContent className="flex items-center gap-2">
            <span>{playing ? t("controls.pause") : t("controls.play")}</span>
            <Kbd>P</Kbd>
          </TooltipContent>
        </Tooltip>
      </div>

      <div className="[grid-area:section] flex flex-wrap items-center justify-center gap-2 text-center text-sm text-muted-foreground">
        <Popover
          open={activePopover === "jumpSection"}
          onOpenChange={(open) => {
            if (open) {
              openJumpSection();
            } else if (activePopover === "jumpSection") {
              setActivePopover(null);
            }
          }}
        >
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-auto px-2 py-1 text-sm font-normal text-muted-foreground hover:text-foreground"
              disabled={!canJumpSection}
            >
              {sectionPositionText}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-2">
            <PopoverHeader className="px-2 pb-2 pt-1">
              <PopoverTitle className="flex items-center justify-between text-sm">
                <span>{t("controls.jumpSection.title")}</span>
                <Kbd>S</Kbd>
              </PopoverTitle>
            </PopoverHeader>
            <div
              ref={sectionListRef}
              tabIndex={0}
              role="listbox"
              aria-label={t("controls.jumpSection.title")}
              onKeyDown={handleSectionListKeyDown}
              className="flex max-h-60 flex-col gap-0.5 overflow-y-auto outline-none"
            >
              {sections.map((section, index) => {
                const isCurrent = section.id === currentSection?.id;
                const isHighlighted = index === highlightedSectionIndex;
                return (
                  <button
                    key={section.id}
                    type="button"
                    role="option"
                    aria-selected={isHighlighted}
                    onMouseEnter={() => {
                      setHighlightedSectionIndex(index);
                    }}
                    onClick={() => {
                      onSectionChange(section.position);
                      setActivePopover(null);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm transition-colors",
                      isHighlighted && "bg-accent text-accent-foreground",
                      isCurrent && "font-medium",
                    )}
                  >
                    <span className="truncate">
                      {section.position + 1}. {section.name}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {t("controls.jumpSection.barRange", {
                        start: section.startBar,
                        end: section.endBar,
                      })}
                    </span>
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>

        {totalBars > 0 && (
          <Popover
            open={activePopover === "jumpBar"}
            onOpenChange={(open) => {
              if (open) {
                openJumpBar();
              } else if (activePopover === "jumpBar") {
                setActivePopover(null);
              }
            }}
          >
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-auto gap-1 px-2 py-1 text-xs font-normal text-muted-foreground hover:text-foreground"
                disabled={!canJumpBar}
                aria-label={t("controls.jumpBar.openLabel")}
              >
                <HashIcon className="size-3" />
                <span>
                  {currentBar}/{totalBars}
                </span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-60">
              <PopoverHeader>
                <PopoverTitle className="flex items-center justify-between text-sm">
                  <span>{t("controls.jumpBar.title")}</span>
                  <Kbd>B</Kbd>
                </PopoverTitle>
                <PopoverDescription>
                  {t("controls.jumpBar.description", { total: totalBars })}
                </PopoverDescription>
              </PopoverHeader>
              <form
                onSubmit={handleJumpBarSubmit}
                className="mt-3 flex items-center gap-2"
              >
                <Input
                  ref={barInputRef}
                  type="number"
                  min={1}
                  max={totalBars}
                  value={barInput}
                  onChange={(event) => {
                    setBarInput(event.target.value);
                  }}
                  aria-label={t("controls.jumpBar.inputLabel")}
                />
                <Button type="submit" size="sm">
                  {t("controls.jumpBar.submit")}
                </Button>
              </form>
            </PopoverContent>
          </Popover>
        )}
      </div>

      <div className="[grid-area:btnright] flex items-center gap-3 justify-end">
        <Popover
          open={activePopover === "playback"}
          onOpenChange={(open) => {
            setActivePopover(open ? "playback" : null);
          }}
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t("controls.playbackOptions.openLabel")}
                >
                  <SlidersHorizontalIcon />
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{t("controls.playbackOptions.title")}</span>
              <Kbd>O</Kbd>
            </TooltipContent>
          </Tooltip>
          <PopoverContent className="w-80">
            <PopoverHeader>
              <PopoverTitle>{t("controls.playbackOptions.title")}</PopoverTitle>
              <PopoverDescription>
                {t("controls.playbackOptions.readonlyDuringPlayback")}
              </PopoverDescription>
            </PopoverHeader>

            <div className="mt-4 flex flex-col gap-3">
              <Label className="text-sm font-medium">
                <RabbitIcon size="1rem" />
                {t("controls.playbackOptions.speed")}
                <div className="text-right text-sm text-muted-foreground">
                  {tempoMultiplier.toFixed(2)}x
                </div>
              </Label>
              <Slider
                value={[tempoMultiplier]}
                onValueChange={(value) => {
                  onTempoMultiplierChange(value[0]);
                }}
                min={MIN_TEMPO}
                max={MAX_TEMPO}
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
                  {t("controls.playbackOptions.countIn")}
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

        <Popover
          open={activePopover === "display"}
          onOpenChange={(open) => {
            setActivePopover(open ? "display" : null);
          }}
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t("controls.displayOptions.openLabel")}
                >
                  <EyeIcon />
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{t("controls.displayOptions.title")}</span>
              <Kbd>D</Kbd>
            </TooltipContent>
          </Tooltip>
          <PopoverContent className="w-80">
            <PopoverHeader>
              <PopoverTitle>{t("controls.displayOptions.title")}</PopoverTitle>
            </PopoverHeader>

            <div className="mt-4 flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label
                  className="text-sm font-medium flex items-center gap-2"
                  htmlFor="display-view-mode"
                >
                  <LayoutPanelTopIcon size="1rem" />{" "}
                  {t("controls.displayOptions.viewMode.label")}
                </Label>
                <Select
                  value={sheetDisplayMode}
                  onValueChange={(value) => {
                    setSheetDisplayMode(value as SheetDisplayMode);
                  }}
                >
                  <SelectTrigger id="display-view-mode" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="stacked">
                      {t("controls.displayOptions.viewMode.stacked")}
                    </SelectItem>
                    <SelectItem value="alternating">
                      {t("controls.displayOptions.viewMode.alternating")}
                    </SelectItem>
                    <SelectItem value="full">
                      {t("controls.displayOptions.viewMode.full")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between">
                <Label
                  className="text-sm font-medium flex items-center gap-2"
                  htmlFor="display-show-metronome"
                >
                  <MetronomeIcon size="1rem" />{" "}
                  {t("controls.displayOptions.showMetronome")}
                  <Kbd>M</Kbd>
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
                  <HighlighterIcon size="1rem" />{" "}
                  {t("controls.displayOptions.highlightSection")}
                  <Kbd>H</Kbd>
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
                  <ActivityIcon size="1rem" />{" "}
                  {t("controls.displayOptions.showTimeline")}
                  <Kbd>T</Kbd>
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
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label={
                  isFullScreen
                    ? t("controls.fullscreen.exit")
                    : t("controls.fullscreen.enter")
                }
                onClick={onFullscreenToggle}
              >
                {isFullScreen ? <Minimize2Icon /> : <Maximize2Icon />}
              </Button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>
                {isFullScreen
                  ? t("controls.fullscreen.exit")
                  : t("controls.fullscreen.enter")}
              </span>
              <Kbd>F</Kbd>
            </TooltipContent>
          </Tooltip>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label={t("controls.nextSection")}
              disabled={readonly || isNextDisabled}
              onClick={() => {
                if (currentSection)
                  onSectionChange(currentSection.position + 1);
              }}
            >
              <ChevronRightIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent className="flex items-center gap-2">
            <span>{t("controls.nextSection")}</span>
            <Kbd>L</Kbd>
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
