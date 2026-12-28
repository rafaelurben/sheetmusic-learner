/*
 * (C) 2026. - Rafael Urben
 */
import type { BpmDisplayUnit } from "@/api/generated/openapi";
import NoteValueIcon from "@/components/NoteValueIcon.tsx";
import {
  formatDisplayBpm,
  resolveBpmDisplayUnit,
  toDisplayBpm,
} from "@/service/meterUtils.ts";
import { cn } from "@/shadcn/lib/utils.ts";

interface BpmDisplayProps {
  bpm: number;
  denominator: number;
  bpmDisplayUnit?: BpmDisplayUnit | null;
  isStored?: boolean;
  showBpmSuffix?: boolean;
  className?: string;
}

export default function BpmDisplay({
  bpm,
  denominator,
  bpmDisplayUnit,
  isStored = true,
  showBpmSuffix = true,
  className,
}: Readonly<BpmDisplayProps>) {
  const unit = resolveBpmDisplayUnit(denominator, bpmDisplayUnit);
  const displayValue = isStored
    ? toDisplayBpm(bpm, denominator, bpmDisplayUnit)
    : bpm;
  const formatted = formatDisplayBpm(displayValue);

  if (!unit) {
    return (
      <span className={cn("inline-flex items-center", className)}>
        {formatted}
        {showBpmSuffix ? " BPM" : ""}
      </span>
    );
  }

  return (
    <span className={cn("inline-flex items-center gap-0.5", className)}>
      <NoteValueIcon unit={unit} />
      <span>
        = {formatted}
        {showBpmSuffix ? " BPM" : ""}
      </span>
    </span>
  );
}
