/*
 * (C) 2026. - Rafael Urben
 */
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import {
  type BeatLevel,
  getBeatLevelAt,
  getNextBeatLevel,
  setBeatLevelAt,
} from "@/service/meterUtils.ts";
import { cn } from "@/shadcn/lib/utils.ts";

interface BeatPatternBarsProps {
  pattern: string;
  size?: "compact" | "live" | "editor";
  activeBeatIndex?: number | null;
  onChange?: (nextPattern: string) => void;
  style?: CSSProperties;
  className?: string;
}

const LEVEL_HEIGHT_CLASS: Record<BeatLevel, string> = {
  B: "h-full",
  X: "h-2/3",
  x: "h-1/3",
  "-": "h-0",
};

const LEVEL_LABEL_KEY = {
  B: "structure.meter.beatLevel.high",
  X: "structure.meter.beatLevel.accented",
  x: "structure.meter.beatLevel.normal",
  "-": "structure.meter.beatLevel.silent",
} as const satisfies Record<BeatLevel, string>;

export default function BeatPatternBars({
  pattern,
  size = "compact",
  activeBeatIndex = null,
  onChange,
  style,
  className,
}: Readonly<BeatPatternBarsProps>) {
  const { t } = useTranslation("piece");
  const interactive = Boolean(onChange);

  const barDimensions =
    size === "editor"
      ? "h-7 w-6 rounded-sm"
      : size === "live"
        ? "h-4 w-3 rounded-[3px]"
        : "h-3.5 w-2 rounded-[2px]";

  const gapClass =
    size === "editor" ? "gap-1.5" : size === "live" ? "gap-1.5" : "gap-0.5";

  return (
    <div
      className={cn("flex items-end flex-wrap", gapClass, className)}
      style={style}
    >
      {Array.from({ length: pattern.length }, (_, idx) => {
        const level = getBeatLevelAt(pattern, idx);
        const isActive = size === "live" && activeBeatIndex === idx;
        const fillHeight = LEVEL_HEIGHT_CLASS[level];

        if (interactive && onChange) {
          const levelLabel = t(LEVEL_LABEL_KEY[level]);
          return (
            <button
              key={`beat-${idx}`}
              type="button"
              data-beat-index={idx}
              data-beat-level={level}
              aria-label={t("structure.meter.beatButtonAriaLabel", {
                beat: idx + 1,
                level: levelLabel,
              })}
              title={`${idx + 1}: ${levelLabel}`}
              onClick={() => {
                onChange(setBeatLevelAt(pattern, idx, getNextBeatLevel(level)));
              }}
              className={cn(
                "relative flex items-end overflow-hidden border border-muted-foreground/60 bg-muted/60 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer",
                barDimensions,
              )}
            >
              {level !== "-" && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "w-full transition-all duration-100",
                    level === "B"
                      ? "bg-primary"
                      : level === "X"
                        ? "bg-foreground/80"
                        : "bg-foreground/55",
                    fillHeight,
                  )}
                />
              )}
            </button>
          );
        }

        return (
          <div
            key={`beat-${idx}`}
            data-beat-index={idx}
            data-beat-level={level}
            className={cn(
              "relative flex items-end overflow-hidden transition-transform duration-100",
              size === "live"
                ? isActive
                  ? "metronome-beat metronome-beat-active"
                  : "metronome-beat"
                : "border border-muted-foreground/50 bg-muted/50",
              barDimensions,
            )}
          >
            {level !== "-" && (
              <span
                aria-hidden="true"
                className={cn(
                  "metronome-beat-fill w-full",
                  size === "live"
                    ? isActive
                      ? "bg-primary"
                      : "bg-foreground/65"
                    : level === "B"
                      ? "bg-primary/85"
                      : "bg-foreground/60",
                  fillHeight,
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
