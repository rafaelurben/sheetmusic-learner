/*
 * (C) 2026. - Rafael Urben
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { BpmDisplayUnit, MeterChangeDto } from "@/api/generated/openapi";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Card, CardContent } from "@/shadcn/components/ui/card.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shadcn/components/ui/select.tsx";
import BeatPatternBars from "@/components/BeatPatternBars.tsx";
import NoteValueIcon from "@/components/NoteValueIcon.tsx";
import TimeSignatureSelector from "@/pages/piece/structure/TimeSignatureSelector.tsx";
import {
  BPM_DISPLAY_UNITS,
  getBeatPatternPresets,
  getDefaultBeatPattern,
  getDefaultBpmDisplayUnit,
  resolveBeatPattern,
} from "@/service/meterUtils.ts";
import { parseNullableNumberFromInput } from "@/service/utils.ts";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import type { PieceStructureCommandRequestDto } from "@/interfaces/async/request/piece/PieceStructureCommandRequestDto.ts";
import {
  CheckIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

const CUSTOM_PATTERN_VALUE = "__custom__";
const DEFAULT_BPM_UNIT_VALUE = "__default__";

const BPM_UNIT_LABEL_KEY = {
  WHOLE: "structure.meter.bpmUnits.WHOLE",
  DOTTED_HALF: "structure.meter.bpmUnits.DOTTED_HALF",
  HALF: "structure.meter.bpmUnits.HALF",
  DOTTED_QUARTER: "structure.meter.bpmUnits.DOTTED_QUARTER",
  QUARTER: "structure.meter.bpmUnits.QUARTER",
  DOTTED_EIGHTH: "structure.meter.bpmUnits.DOTTED_EIGHTH",
  EIGHTH: "structure.meter.bpmUnits.EIGHTH",
  SIXTEENTH: "structure.meter.bpmUnits.SIXTEENTH",
} as const satisfies Record<BpmDisplayUnit, string>;

interface PieceMeterTabProps {
  pieceId: string;
  structureVersion: number;
  totalBars: number;
  meterChanges: MeterChangeDto[];
  canEdit: boolean;
  selectedMeterId?: string | null;
  onSelectMeter?: (id: string) => void;
  onCommand?: (command: PieceStructureCommandRequestDto) => void;
}

export default function PieceMeterTab({
  pieceId,
  structureVersion,
  totalBars,
  meterChanges,
  canEdit,
  selectedMeterId = null,
  onSelectMeter,
  onCommand,
}: Readonly<PieceMeterTabProps>) {
  const { t } = useTranslation(["piece", "common"]);
  const dispatchCommand = (command: PieceStructureCommandRequestDto) => {
    if (onCommand) {
      onCommand(command);
    } else {
      stompPublishingService.pieceStructureCommand(pieceId, command);
    }
  };
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [startBar, setStartBar] = useState<number | null>(1);
  const [numerator, setNumerator] = useState<number | null>(4);
  const [denominator, setDenominator] = useState<number | null>(4);
  const [beatPattern, setBeatPattern] = useState<string>("Bxxx");
  const [bpmDisplayUnit, setBpmDisplayUnit] = useState<BpmDisplayUnit | null>(
    null,
  );

  const sorted = [...meterChanges].sort((a, b) => a.startBar - b.startBar);

  const resetForm = () => {
    setEditingId(null);
    setIsAdding(false);
  };

  const handleStartAdd = () => {
    setEditingId(null);
    setIsAdding(true);
    setStartBar(
      sorted.length === 0
        ? 1
        : Math.min(totalBars + 1, (sorted.at(-1)?.startBar ?? 1) + 4),
    );
    setNumerator(4);
    setDenominator(4);
    setBeatPattern(getDefaultBeatPattern(4));
    setBpmDisplayUnit(null);
  };

  const handleStartEdit = (mc: MeterChangeDto) => {
    setIsAdding(false);
    setEditingId(mc.id);
    onSelectMeter?.(mc.id);
    setStartBar(mc.startBar);
    setNumerator(mc.numerator);
    setDenominator(mc.denominator);
    setBeatPattern(resolveBeatPattern(mc.numerator, mc.beatPattern));
    setBpmDisplayUnit(mc.bpmDisplayUnit ?? null);
  };

  const handleSignatureChange = (val: {
    numerator?: number | null;
    denominator?: number | null;
  }) => {
    const nextNumerator =
      val.numerator !== undefined ? val.numerator : numerator;
    const nextDenominator =
      val.denominator !== undefined ? val.denominator : denominator;

    if (val.numerator !== undefined) {
      setNumerator(val.numerator);
    }
    if (val.denominator !== undefined) {
      setDenominator(val.denominator);
    }

    if (
      nextNumerator != null &&
      nextNumerator >= 1 &&
      beatPattern.length !== nextNumerator
    ) {
      setBeatPattern(getDefaultBeatPattern(nextNumerator));
    } else if (
      nextNumerator != null &&
      nextNumerator >= 1 &&
      nextDenominator != null &&
      nextDenominator >= 1 &&
      val.denominator !== undefined
    ) {
      const presets = getBeatPatternPresets(nextNumerator, nextDenominator);
      if (presets.every((p) => p.pattern !== beatPattern)) {
        setBeatPattern(getDefaultBeatPattern(nextNumerator));
      }
    }
  };

  const handleSave = () => {
    if (
      !startBar ||
      !numerator ||
      !denominator ||
      startBar < 1 ||
      numerator < 1 ||
      denominator < 1
    ) {
      toast.error(t("structure.meter.invalidInput"));
      return;
    }
    const resolvedPattern = resolveBeatPattern(numerator, beatPattern);
    const defaultPattern = getDefaultBeatPattern(numerator);
    dispatchCommand({
      expectedVersion: structureVersion,
      commandType: "UPSERT_METER_CHANGE",
      ...(editingId ? { id: editingId } : {}),
      startBar,
      numerator,
      denominator,
      beatPattern: resolvedPattern === defaultPattern ? null : resolvedPattern,
      bpmDisplayUnit,
    });
    resetForm();
  };

  const handleRemove = (id: string) => {
    dispatchCommand({
      expectedVersion: structureVersion,
      commandType: "REMOVE_METER_CHANGE",
      id,
    });
  };

  const renderBeatPatternEditor = () => {
    if (!numerator || numerator < 1 || !denominator || denominator < 1) {
      return null;
    }
    const currentPattern = resolveBeatPattern(numerator, beatPattern);
    const presets = getBeatPatternPresets(numerator, denominator);
    const matchedPreset = presets.find((p) => p.pattern === currentPattern);
    const selectValue = matchedPreset ? matchedPreset.id : CUSTOM_PATTERN_VALUE;
    const defaultBpmUnit = getDefaultBpmDisplayUnit(denominator);

    return (
      <div className="space-y-2">
        <div>
          <Label className="text-xs text-muted-foreground">
            {t("structure.meter.metronomePattern")}
          </Label>
          <Select
            value={selectValue}
            onValueChange={(value) => {
              const preset = presets.find((p) => p.id === value);
              if (preset) {
                setBeatPattern(preset.pattern);
              }
            }}
          >
            <SelectTrigger className="mt-1 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {presets.map((preset) => (
                <SelectItem key={preset.id} value={preset.id}>
                  {t(preset.labelKey)}
                </SelectItem>
              ))}
              {selectValue === CUSTOM_PATTERN_VALUE && (
                <SelectItem value={CUSTOM_PATTERN_VALUE}>
                  {t("structure.meter.presets.custom")}
                </SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <BeatPatternBars
            pattern={currentPattern}
            size="editor"
            onChange={setBeatPattern}
          />
          <p className="text-[11px] text-muted-foreground">
            {t("structure.meter.beatPatternHint")}
          </p>
        </div>

        <div>
          <Label className="text-xs text-muted-foreground">
            {t("structure.meter.bpmDisplayUnit")}
          </Label>
          <Select
            value={bpmDisplayUnit ?? DEFAULT_BPM_UNIT_VALUE}
            onValueChange={(value) => {
              setBpmDisplayUnit(
                value === DEFAULT_BPM_UNIT_VALUE
                  ? null
                  : (value as BpmDisplayUnit),
              );
            }}
          >
            <SelectTrigger className="mt-1 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={DEFAULT_BPM_UNIT_VALUE}>
                <span className="inline-flex items-center gap-1.5">
                  {defaultBpmUnit && <NoteValueIcon unit={defaultBpmUnit} />}
                  <span>{t("structure.meter.bpmDisplayUnitDefault")}</span>
                </span>
              </SelectItem>
              {BPM_DISPLAY_UNITS.map((unit) => (
                <SelectItem key={unit} value={unit}>
                  <span className="inline-flex items-center gap-1.5">
                    <NoteValueIcon unit={unit} />
                    <span>{t(BPM_UNIT_LABEL_KEY[unit])}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-2">
      {sorted.length === 0 && !isAdding && (
        <p className="text-sm text-muted-foreground">
          {t("structure.meter.empty")}
        </p>
      )}

      {sorted.map((mc) =>
        editingId === mc.id ? (
          <Card key={mc.id} className="py-3 border-primary/50">
            <CardContent className="space-y-3 px-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs text-muted-foreground">
                    {t("structure.fields.startBar")}
                  </Label>
                  <Input
                    className="mt-1"
                    type="number"
                    min={1}
                    disabled={mc.startBar === 1}
                    value={startBar ?? ""}
                    onChange={(e) => {
                      setStartBar(parseNullableNumberFromInput(e.target.value));
                    }}
                  />
                </div>
                <TimeSignatureSelector
                  numerator={numerator}
                  denominator={denominator}
                  onSignatureChange={handleSignatureChange}
                />
              </div>
              {renderBeatPatternEditor()}
              <div className="flex justify-end gap-1">
                <Button size="sm" variant="outline" onClick={resetForm}>
                  <XIcon className="size-3.5" />
                </Button>
                <Button size="sm" onClick={handleSave}>
                  <CheckIcon className="size-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card
            key={mc.id}
            data-selected={selectedMeterId === mc.id || undefined}
            className={
              selectedMeterId === mc.id
                ? "py-2 border-primary bg-accent/40 ring-1 ring-primary/50 transition-colors"
                : "py-2 transition-colors"
            }
          >
            <CardContent className="flex items-center justify-between px-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">
                    {mc.numerator}/{mc.denominator}
                  </span>
                  <BeatPatternBars
                    pattern={resolveBeatPattern(mc.numerator, mc.beatPattern)}
                    size="compact"
                  />
                  {mc.bpmDisplayUnit && (
                    <span
                      className="inline-flex items-center text-xs text-muted-foreground"
                      title={t(BPM_UNIT_LABEL_KEY[mc.bpmDisplayUnit])}
                    >
                      <NoteValueIcon unit={mc.bpmDisplayUnit} />
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">
                  {mc.startBar === 1
                    ? t("structure.meter.initialMeter")
                    : t("structure.meter.fromBar", { bar: mc.startBar })}
                </div>
              </div>
              {canEdit && (
                <div className="flex items-center gap-1">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t("structure.meter.editAriaLabel", {
                      bar: mc.startBar,
                    })}
                    onClick={() => {
                      handleStartEdit(mc);
                    }}
                  >
                    <PencilIcon className="size-3.5" />
                  </Button>
                  {mc.startBar > 1 && (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t("structure.meter.deleteAriaLabel", {
                        bar: mc.startBar,
                      })}
                      onClick={() => {
                        handleRemove(mc.id);
                      }}
                    >
                      <Trash2Icon className="size-3.5" />
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        ),
      )}

      {isAdding && (
        <Card className="py-3 border-primary/50">
          <CardContent className="space-y-3 px-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs text-muted-foreground">
                  {t("structure.fields.startBar")}
                </Label>
                <Input
                  className="mt-1"
                  type="number"
                  min={1}
                  value={startBar ?? ""}
                  onChange={(e) => {
                    setStartBar(parseNullableNumberFromInput(e.target.value));
                  }}
                />
              </div>
              <TimeSignatureSelector
                numerator={numerator}
                denominator={denominator}
                onSignatureChange={handleSignatureChange}
              />
            </div>
            {renderBeatPatternEditor()}
            <div className="flex justify-end gap-1">
              <Button size="sm" variant="outline" onClick={resetForm}>
                {t("common:actions.cancel")}
              </Button>
              <Button size="sm" onClick={handleSave}>
                {t("structure.meter.add")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {canEdit && !isAdding && (
        <Button
          className="w-full gap-2"
          variant="outline"
          size="sm"
          onClick={handleStartAdd}
        >
          <PlusIcon className="size-4" />
          {t("structure.meter.addChange")}
        </Button>
      )}
    </div>
  );
}
