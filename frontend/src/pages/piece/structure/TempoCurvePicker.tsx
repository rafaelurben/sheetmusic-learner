/*
 * (C) 2026. - Rafael Urben
 */
import type { TempoCurve } from "@/api/generated/openapi";
import { cn } from "@/shadcn/lib/utils.ts";
import { useTranslation } from "react-i18next";

interface TempoCurvePickerProps {
  value: TempoCurve;
  onChange: (curve: TempoCurve) => void;
}

const CURVE_OPTIONS: {
  value: TempoCurve;
  path: string;
}[] = [
  {
    value: "LINEAR",
    path: "M 4 24 L 36 4",
  },
  {
    value: "EASE_IN",
    path: "M 4 24 Q 26 24 36 4",
  },
  {
    value: "EASE_OUT",
    path: "M 4 24 Q 14 4 36 4",
  },
  {
    value: "EASE_IN_OUT",
    path: "M 4 24 C 18 24, 22 4, 36 4",
  },
  {
    value: "EXPONENTIAL",
    path: "M 4 24 Q 24 20 36 4",
  },
];

export default function TempoCurvePicker({
  value,
  onChange,
}: Readonly<TempoCurvePickerProps>) {
  const { t } = useTranslation("piece");

  return (
    <div className="grid grid-cols-5 gap-1">
      {CURVE_OPTIONS.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            title={t(`structure.tempoCurve.${opt.value}.description`)}
            aria-pressed={selected}
            onClick={() => {
              onChange(opt.value);
            }}
            className={cn(
              "flex flex-col items-center gap-1 rounded-md border p-1.5 text-[10px] transition-colors",
              selected
                ? "border-primary bg-primary/10 text-foreground font-medium"
                : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground",
            )}
          >
            <svg
              viewBox="0 0 40 28"
              className="h-5 w-8 overflow-visible"
              aria-hidden="true"
            >
              <path
                d={opt.path}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <span className="truncate">
              {t(`structure.tempoCurve.${opt.value}.label`)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
