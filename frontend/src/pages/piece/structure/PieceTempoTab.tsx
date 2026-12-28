/*
 * (C) 2026. - Rafael Urben
 */
import { useEffect, useRef, useState } from "react";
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
import { parseNullableNumberFromInput } from "@/service/utils.ts";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import { createRampPreviewPlaylist } from "@/service/metronomeUtils.ts";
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
}

const CURVE_LABELS: Record<TempoCurve, string> = {
  LINEAR: "Linear",
  EASE_IN: "Ease In",
  EASE_OUT: "Ease Out",
  EASE_IN_OUT: "S-Curve",
  EXPONENTIAL: "Exponential",
};

export default function PieceTempoTab({
  pieceId,
  structure,
  canEdit,
  selectedTempoId = null,
  onSelectTempo,
}: Readonly<PieceTempoTabProps>) {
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
      toast.error("Unable to play audio preview.");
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
    setEndBar(event.endBar ?? event.startBar + 1);
    setEndBeat(event.endBeat ?? 1);
    setStartBpm(event.startBpm ?? null);
    setTargetBpm(event.targetBpm);
    setCurve(event.curve ?? "LINEAR");
    setLabel(event.label ?? "");
  };

  const handleSave = () => {
    if (!startBar || !startBeat || !targetBpm || targetBpm <= 0) {
      toast.error("Start bar, start beat, and target BPM (> 0) are required.");
      return;
    }

    const trimmedLabel = label.trim() || null;

    if (eventType === "SET") {
      stompPublishingService.pieceStructureCommand(pieceId, {
        expectedVersion: structure.version,
        commandType: "UPSERT_TEMPO_EVENT",
        ...(editingId ? { id: editingId } : {}),
        type: "SET",
        startBar,
        startBeat,
        targetBpm,
        label: trimmedLabel,
      });
    } else {
      if (!endBar || !endBeat) {
        toast.error("End bar and end beat are required for a tempo ramp.");
        return;
      }
      stompPublishingService.pieceStructureCommand(pieceId, {
        expectedVersion: structure.version,
        commandType: "UPSERT_TEMPO_EVENT",
        ...(editingId ? { id: editingId } : {}),
        type: "RAMP",
        startBar,
        startBeat,
        endBar,
        endBeat,
        startBpm,
        targetBpm,
        curve,
        label: trimmedLabel,
      });
    }
    resetForm();
  };

  const isInitialTempo = (event: TempoEventDto) =>
    event.type === "SET" && event.startBar === 1 && event.startBeat === 1;

  const renderForm = (submitLabel: string, lockInitial = false) => (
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
              Step change
            </Button>
            <Button
              type="button"
              size="sm"
              variant={eventType === "RAMP" ? "default" : "outline"}
              onClick={() => {
                setEventType("RAMP");
              }}
            >
              Accel. / Rit.
            </Button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label className="text-xs text-muted-foreground">Start bar</Label>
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
            <Label className="text-xs text-muted-foreground">Start beat</Label>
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
              <Label className="text-xs text-muted-foreground">End bar</Label>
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
              <Label className="text-xs text-muted-foreground">End beat</Label>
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
              <Label className="text-xs text-muted-foreground">
                Start BPM (auto)
              </Label>
              <Input
                className="mt-1"
                type="number"
                min={1}
                placeholder="Inherit"
                value={startBpm ?? ""}
                onChange={(e) => {
                  setStartBpm(parseNullableNumberFromInput(e.target.value));
                }}
              />
            </div>
          )}
          <div className={eventType === "SET" ? "col-span-2" : ""}>
            <Label className="text-xs text-muted-foreground">
              {eventType === "RAMP" ? "Target BPM" : "BPM"}
            </Label>
            <Input
              className="mt-1"
              type="number"
              min={1}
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
              Acceleration curve
            </Label>
            <TempoCurvePicker value={curve} onChange={setCurve} />
          </div>
        )}

        <div>
          <Label className="text-xs text-muted-foreground">
            Label (optional)
          </Label>
          <Input
            className="mt-1"
            maxLength={40}
            placeholder={
              eventType === "RAMP"
                ? "e.g. accel., rit."
                : "e.g. Allegro, a tempo"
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

  return (
    <div className="space-y-2">
      {structure.tempoEvents.length === 0 && !isAdding && (
        <p className="text-sm text-muted-foreground">
          No tempo defined yet. Add a section or initial tempo to get started.
        </p>
      )}

      {structure.tempoEvents.map((event) =>
        editingId === event.id ? (
          <div key={event.id}>
            {renderForm("Save tempo", isInitialTempo(event))}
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
                  <span className="text-sm font-medium">
                    {event.type === "RAMP"
                      ? `${event.startBpm ? `${event.startBpm} → ` : "→ "}${event.targetBpm} BPM`
                      : `${event.targetBpm} BPM`}
                  </span>
                  {event.type === "RAMP" && event.curve && (
                    <Badge variant="secondary" className="text-[10px]">
                      {CURVE_LABELS[event.curve]}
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
                    ? `Bar ${event.startBar}:${event.startBeat} → Bar ${event.endBar ?? event.startBar}:${event.endBeat ?? event.startBeat}`
                    : isInitialTempo(event)
                      ? "Initial tempo (Bar 1:1)"
                      : `From Bar ${event.startBar}:${event.startBeat}`}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {event.type === "RAMP" && (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={
                      previewingId === event.id
                        ? "Stop ramp preview"
                        : "Preview tempo ramp"
                    }
                    title="Preview ramp audio"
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
                      aria-label={`Edit tempo at bar ${event.startBar}`}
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
                        aria-label={`Delete tempo at bar ${event.startBar}`}
                        onClick={() => {
                          stompPublishingService.pieceStructureCommand(
                            pieceId,
                            {
                              expectedVersion: structure.version,
                              commandType: "REMOVE_TEMPO_EVENT",
                              id: event.id,
                            },
                          );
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
        ),
      )}

      {isAdding && renderForm("Add tempo")}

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
            Tempo change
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
            Accel. / Rit.
          </Button>
        </div>
      )}
    </div>
  );
}
