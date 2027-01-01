/*
 * (C) 2026. - Rafael Urben
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  PieceStructureDto,
  TempoCurve,
  TempoEventDto,
  TempoEventType,
} from "@/api/generated/openapi";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import { Card, CardContent } from "@/shadcn/components/ui/card.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import TempoCurvePicker from "@/pages/piece/structure/TempoCurvePicker.tsx";
import BpmDisplay from "@/components/BpmDisplay.tsx";
import NoteValueIcon from "@/components/NoteValueIcon.tsx";
import { parseNullableNumberFromInput } from "@/service/utils.ts";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import type { PieceStructureCommandRequestDto } from "@/interfaces/async/request/piece/PieceStructureCommandRequestDto.ts";
import {
  createRampPreviewPlaylist,
  getMeterAtBar,
} from "@/service/metronomeUtils.ts";
import {
  resolveBpmDisplayUnit,
  roundEditableBpm,
  toDisplayBpm,
  toStoredBpm,
} from "@/service/meterUtils.ts";
import { metronomeService } from "@/service/metronomeService.ts";
import {
  CheckIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  SquareIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

interface PieceTempoTabProps {
  pieceId: string;
  structure: PieceStructureDto;
  canEdit: boolean;
  selectedTempoId?: string | null;
  onSelectTempo?: (id: string) => void;
  onCommand?: (command: PieceStructureCommandRequestDto) => void;
}

export default function PieceTempoTab({
  pieceId,
  structure,
  canEdit,
  selectedTempoId = null,
  onSelectTempo,
  onCommand,
}: Readonly<PieceTempoTabProps>) {
  const { t } = useTranslation("piece");
  const dispatchCommand = (command: PieceStructureCommandRequestDto) => {
    if (onCommand) {
      onCommand(command);
    } else {
      stompPublishingService.pieceStructureCommand(pieceId, command);
    }
  };
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [eventType, setEventType] = useState<TempoEventType>("SET");
  const [startBar, setStartBar] = useState<number | null>(1);
  const [startBeat, setStartBeat] = useState<number | null>(1);
  const [endBar, setEndBar] = useState<number | null>(2);
  const [endBeat, setEndBeat] = useState<number | null>(1);
  const [startBpm, setStartBpm] = useState<number | null>(null);
  const [targetBpm, setTargetBpm] = useState<number | null>(120);
  const [curve, setCurve] = useState<TempoCurve>("LINEAR");
  const [label, setLabel] = useState("");

  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const stopPreviewRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      stopPreviewRef.current?.();
    };
  }, []);

  const stopPreview = () => {
    stopPreviewRef.current?.();
    stopPreviewRef.current = null;
    setPreviewingId(null);
  };

  const handleTogglePreview = async (event: TempoEventDto) => {
    if (previewingId === event.id) {
      stopPreview();
      return;
    }
    stopPreview();

    try {
      await metronomeService.initializeAudioContext();
      const playlist = createRampPreviewPlaylist(structure, event, 1);
      if (playlist.length === 0) return;

      const totalMs =
        playlist.reduce((sum, item) => sum + item.duration, 0) * 1000;
      const stopAudio = metronomeService.playMetronomePlaylist(
        playlist,
        new Date(),
      );
      const timer = window.setTimeout(() => {
        setPreviewingId(null);
        stopPreviewRef.current = null;
      }, totalMs + 50);

      stopPreviewRef.current = () => {
        window.clearTimeout(timer);
        stopAudio();
      };
      setPreviewingId(event.id);
    } catch (err) {
      console.error("Failed to preview tempo ramp", err);
      toast.error(t("structure.tempo.previewAudioError"));
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setIsAdding(false);
  };

  const startCreate = (type: TempoEventType) => {
    setEditingId(null);
    setIsAdding(true);
    setEventType(type);
    const defaultStart = Math.min(Math.max(1, structure.totalBars), 1);
    setStartBar(defaultStart);
    setStartBeat(1);
    setEndBar(Math.min(Math.max(1, structure.totalBars), defaultStart + 2));
    setEndBeat(1);
    setStartBpm(null);
    setTargetBpm(type === "RAMP" ? 140 : 120);
    setCurve("LINEAR");
    setLabel(type === "RAMP" ? "accel." : "");
  };

  const startEdit = (event: TempoEventDto) => {
    setIsAdding(false);
    setEditingId(event.id);
    onSelectTempo?.(event.id);
    setEventType(event.type);
    setStartBar(event.startBar);
    setStartBeat(event.startBeat);
    const resolvedEndBar = event.endBar ?? event.startBar + 1;
    setEndBar(resolvedEndBar);
    setEndBeat(event.endBeat ?? 1);
    const startMeter = getMeterAtBar(event.startBar, structure.meterChanges);
    const targetMeter = getMeterAtBar(
      event.type === "RAMP" ? (event.endBar ?? event.startBar) : event.startBar,
      structure.meterChanges,
    );
    setStartBpm(
      event.startBpm != null
        ? roundEditableBpm(
            toDisplayBpm(
              event.startBpm,
              startMeter.denominator,
              startMeter.bpmDisplayUnit,
            ),
          )
        : null,
    );
    setTargetBpm(
      roundEditableBpm(
        toDisplayBpm(
          event.targetBpm,
          targetMeter.denominator,
          targetMeter.bpmDisplayUnit,
        ),
      ),
    );
    setCurve(event.curve ?? "LINEAR");
    setLabel(event.label ?? "");
  };

  const handleSave = () => {
    if (!startBar || !startBeat || !targetBpm || targetBpm <= 0) {
      toast.error(t("structure.tempo.validationRequired"));
      return;
    }

    const trimmedLabel = label.trim() || null;

    if (eventType === "SET") {
      const meter = getMeterAtBar(startBar, structure.meterChanges);
      const storedTargetBpm = toStoredBpm(
        targetBpm,
        meter.denominator,
        meter.bpmDisplayUnit,
      );
      dispatchCommand({
        expectedVersion: structure.version,
        commandType: "UPSERT_TEMPO_EVENT",
        ...(editingId ? { id: editingId } : {}),
        type: "SET",
        startBar,
        startBeat,
        targetBpm: storedTargetBpm,
        label: trimmedLabel,
      });
    } else {
      if (!endBar || !endBeat) {
        toast.error(t("structure.tempo.validationRampEnd"));
        return;
      }
      const startMeter = getMeterAtBar(startBar, structure.meterChanges);
      const endMeter = getMeterAtBar(endBar, structure.meterChanges);
      const storedStartBpm =
        startBpm != null
          ? toStoredBpm(
              startBpm,
              startMeter.denominator,
              startMeter.bpmDisplayUnit,
            )
          : null;
      const storedTargetBpm = toStoredBpm(
        targetBpm,
        endMeter.denominator,
        endMeter.bpmDisplayUnit,
      );
      dispatchCommand({
        expectedVersion: structure.version,
        commandType: "UPSERT_TEMPO_EVENT",
        ...(editingId ? { id: editingId } : {}),
        type: "RAMP",
        startBar,
        startBeat,
        endBar,
        endBeat,
        startBpm: storedStartBpm,
        targetBpm: storedTargetBpm,
        curve,
        label: trimmedLabel,
      });
    }
    resetForm();
  };

  const isInitialTempo = (event: TempoEventDto) =>
    event.type === "SET" && event.startBar === 1 && event.startBeat === 1;

  const renderForm = (submitLabel: string, lockInitial = false) => {
    const startMeter = getMeterAtBar(startBar ?? 1, structure.meterChanges);
    const targetMeter = getMeterAtBar(
      eventType === "RAMP" ? (endBar ?? startBar ?? 1) : (startBar ?? 1),
      structure.meterChanges,
    );
    const startUnit = resolveBpmDisplayUnit(
      startMeter.denominator,
      startMeter.bpmDisplayUnit,
    );
    const targetUnit = resolveBpmDisplayUnit(
      targetMeter.denominator,
      targetMeter.bpmDisplayUnit,
    );

    return (
      <Card className="py-3 border-primary/50">
        <CardContent className="space-y-3 px-3">
          {!lockInitial && (
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={eventType === "SET" ? "default" : "outline"}
                onClick={() => {
                  setEventType("SET");
                }}
              >
                {t("structure.tempo.stepChange")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={eventType === "RAMP" ? "default" : "outline"}
                onClick={() => {
                  setEventType("RAMP");
                }}
              >
                {t("structure.tempo.ramp")}
              </Button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs text-muted-foreground">
                {t("structure.tempo.startBar")}
              </Label>
              <Input
                className="mt-1"
                type="number"
                min={1}
                max={Math.max(1, structure.totalBars)}
                disabled={lockInitial}
                value={startBar ?? ""}
                onChange={(e) => {
                  setStartBar(parseNullableNumberFromInput(e.target.value));
                }}
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">
                {t("structure.tempo.startBeat")}
              </Label>
              <Input
                className="mt-1"
                type="number"
                min={1}
                step={0.25}
                disabled={lockInitial}
                value={startBeat ?? ""}
                onChange={(e) => {
                  setStartBeat(parseNullableNumberFromInput(e.target.value));
                }}
              />
            </div>
          </div>

          {eventType === "RAMP" && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs text-muted-foreground">
                  {t("structure.tempo.endBar")}
                </Label>
                <Input
                  className="mt-1"
                  type="number"
                  min={startBar ?? 1}
                  max={Math.max(1, structure.totalBars)}
                  value={endBar ?? ""}
                  onChange={(e) => {
                    setEndBar(parseNullableNumberFromInput(e.target.value));
                  }}
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">
                  {t("structure.tempo.endBeat")}
                </Label>
                <Input
                  className="mt-1"
                  type="number"
                  min={1}
                  step={0.25}
                  value={endBeat ?? ""}
                  onChange={(e) => {
                    setEndBeat(parseNullableNumberFromInput(e.target.value));
                  }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {eventType === "RAMP" && (
              <div>
                <Label className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  {startUnit && <NoteValueIcon unit={startUnit} />}
                  <span>{t("structure.tempo.startBpmAuto")}</span>
                </Label>
                <Input
                  className="mt-1"
                  type="number"
                  min={1}
                  step="any"
                  placeholder={t("structure.tempo.inheritPlaceholder")}
                  value={startBpm ?? ""}
                  onChange={(e) => {
                    setStartBpm(parseNullableNumberFromInput(e.target.value));
                  }}
                />
              </div>
            )}
            <div className={eventType === "SET" ? "col-span-2" : ""}>
              <Label className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                {targetUnit && <NoteValueIcon unit={targetUnit} />}
                <span>
                  {eventType === "RAMP"
                    ? t("structure.tempo.targetBpm")
                    : t("structure.tempo.bpm")}
                </span>
              </Label>
              <Input
                className="mt-1"
                type="number"
                min={1}
                step="any"
                value={targetBpm ?? ""}
                onChange={(e) => {
                  setTargetBpm(parseNullableNumberFromInput(e.target.value));
                }}
              />
            </div>
          </div>

          {eventType === "RAMP" && (
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">
                {t("structure.tempo.accelerationCurve")}
              </Label>
              <TempoCurvePicker value={curve} onChange={setCurve} />
            </div>
          )}

          <div>
            <Label className="text-xs text-muted-foreground">
              {t("structure.tempo.labelOptional")}
            </Label>
            <Input
              className="mt-1"
              maxLength={40}
              placeholder={
                eventType === "RAMP"
                  ? t("structure.tempo.rampLabelPlaceholder")
                  : t("structure.tempo.setLabelPlaceholder")
              }
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
              }}
            />
          </div>

          <div className="flex justify-end gap-1">
            <Button size="sm" variant="outline" onClick={resetForm}>
              <XIcon className="size-3.5" />
            </Button>
            <Button size="sm" onClick={handleSave}>
              <CheckIcon className="size-3.5 mr-1" />
              {submitLabel}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-2">
      {structure.tempoEvents.length === 0 && !isAdding && (
        <p className="text-sm text-muted-foreground">
          {t("structure.tempo.empty")}
        </p>
      )}

      {structure.tempoEvents.map((event) => {
        const startMeter = getMeterAtBar(
          event.startBar,
          structure.meterChanges,
        );
        const endMeter = getMeterAtBar(
          event.endBar ?? event.startBar,
          structure.meterChanges,
        );
        return editingId === event.id ? (
          <div key={event.id}>
            {renderForm(t("structure.tempo.saveTempo"), isInitialTempo(event))}
          </div>
        ) : (
          <Card
            key={event.id}
            data-selected={selectedTempoId === event.id || undefined}
            className={
              selectedTempoId === event.id
                ? "py-2 border-primary bg-accent/40 ring-1 ring-primary/50 transition-colors"
                : "py-2 transition-colors"
            }
          >
            <CardContent className="flex items-center justify-between gap-2 px-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-sm font-medium">
                    {event.type === "RAMP" ? (
                      <>
                        {event.startBpm != null && (
                          <BpmDisplay
                            bpm={event.startBpm}
                            denominator={startMeter.denominator}
                            bpmDisplayUnit={startMeter.bpmDisplayUnit}
                            showBpmSuffix={false}
                          />
                        )}
                        <span>→</span>
                        <BpmDisplay
                          bpm={event.targetBpm}
                          denominator={endMeter.denominator}
                          bpmDisplayUnit={endMeter.bpmDisplayUnit}
                        />
                      </>
                    ) : (
                      <BpmDisplay
                        bpm={event.targetBpm}
                        denominator={startMeter.denominator}
                        bpmDisplayUnit={startMeter.bpmDisplayUnit}
                      />
                    )}
                  </span>
                  {event.type === "RAMP" && event.curve && (
                    <Badge variant="secondary" className="text-[10px]">
                      {t(`structure.tempo.curveLabels.${event.curve}`)}
                    </Badge>
                  )}
                  {event.label && (
                    <span className="text-xs italic text-muted-foreground">
                      {event.label}
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">
                  {event.type === "RAMP"
                    ? t("structure.tempo.rampRange", {
                        startBar: event.startBar,
                        startBeat: event.startBeat,
                        endBar: event.endBar ?? event.startBar,
                        endBeat: event.endBeat ?? event.startBeat,
                      })
                    : isInitialTempo(event)
                      ? t("structure.tempo.initialTempo")
                      : t("structure.tempo.fromBarBeat", {
                          bar: event.startBar,
                          beat: event.startBeat,
                        })}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {event.type === "RAMP" && (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={
                      previewingId === event.id
                        ? t("structure.tempo.stopRampPreviewAriaLabel")
                        : t("structure.tempo.previewRampAriaLabel")
                    }
                    title={t("structure.tempo.previewRampTitle")}
                    onClick={() => {
                      void handleTogglePreview(event);
                    }}
                  >
                    {previewingId === event.id ? (
                      <SquareIcon className="size-3.5" />
                    ) : (
                      <PlayIcon className="size-3.5" />
                    )}
                  </Button>
                )}
                {canEdit && (
                  <>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t("structure.tempo.editAriaLabel", {
                        bar: event.startBar,
                      })}
                      onClick={() => {
                        startEdit(event);
                      }}
                    >
                      <PencilIcon className="size-3.5" />
                    </Button>
                    {!isInitialTempo(event) && (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={t("structure.tempo.deleteAriaLabel", {
                          bar: event.startBar,
                        })}
                        onClick={() => {
                          dispatchCommand({
                            expectedVersion: structure.version,
                            commandType: "REMOVE_TEMPO_EVENT",
                            id: event.id,
                          });
                        }}
                      >
                        <Trash2Icon className="size-3.5" />
                      </Button>
                    )}
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}

      {isAdding && renderForm(t("structure.tempo.addTempo"))}

      {canEdit && !isAdding && structure.totalBars > 0 && (
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              startCreate("SET");
            }}
          >
            <PlusIcon className="size-3.5" />
            {t("structure.tempo.addTempoChange")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              startCreate("RAMP");
            }}
          >
            <PlusIcon className="size-3.5" />
            {t("structure.tempo.ramp")}
          </Button>
        </div>
      )}
    </div>
  );
}
