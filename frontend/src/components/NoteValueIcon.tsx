/*
 * (C) 2026. - Rafael Urben
 */
import type { BpmDisplayUnit } from "@/api/generated/openapi";
import { cn } from "@/shadcn/lib/utils.ts";

interface NoteValueIconProps {
  unit: BpmDisplayUnit;
  className?: string;
}

export default function NoteValueIcon({
  unit,
  className,
}: Readonly<NoteValueIconProps>) {
  const isDotted =
    unit === "DOTTED_HALF" ||
    unit === "DOTTED_QUARTER" ||
    unit === "DOTTED_EIGHTH";
  const isHollow =
    unit === "WHOLE" || unit === "HALF" || unit === "DOTTED_HALF";
  const hasStem = unit !== "WHOLE";
  const flagCount =
    unit === "EIGHTH" || unit === "DOTTED_EIGHTH"
      ? 1
      : unit === "SIXTEENTH"
        ? 2
        : 0;

  return (
    <svg
      viewBox="0 0 22 24"
      fill="none"
      aria-hidden="true"
      className={cn(
        "inline-block h-[1.15em] w-auto shrink-0 align-middle",
        className,
      )}
    >
      {/* Notehead */}
      {unit === "WHOLE" ? (
        <ellipse
          cx="10"
          cy="17.5"
          rx="5.2"
          ry="3.6"
          stroke="currentColor"
          strokeWidth="2.1"
          transform="rotate(-12 10 17.5)"
        />
      ) : (
        <ellipse
          cx="7.5"
          cy="18.2"
          rx="4.3"
          ry="3.1"
          fill={isHollow ? "none" : "currentColor"}
          stroke="currentColor"
          strokeWidth={isHollow ? "1.9" : "0.6"}
          transform="rotate(-22 7.5 18.2)"
        />
      )}

      {/* Stem */}
      {hasStem && (
        <line
          x1="11.2"
          y1="17.2"
          x2="11.2"
          y2="3"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      )}

      {/* First flag (8th / 16th) */}
      {flagCount >= 1 && (
        <path
          d="M11.2 3.2 C15.2 4.6, 17.4 7.6, 16.0 11.4"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          fill="none"
        />
      )}

      {/* Second flag (16th) */}
      {flagCount >= 2 && (
        <path
          d="M11.2 7.6 C15.2 9.0, 17.4 12.0, 16.0 15.6"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          fill="none"
        />
      )}

      {/* Augmentation dot */}
      {isDotted && <circle cx="15.8" cy="18.2" r="1.5" fill="currentColor" />}
    </svg>
  );
}
