/*
 * (C) 2026. - Rafael Urben
 */
import { useState } from "react";
import type {
  PauseRuleDto,
  RepeatRuleDto,
  VoltaDto,
} from "@/api/generated/openapi";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Card, CardContent } from "@/shadcn/components/ui/card.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import { Separator } from "@/shadcn/components/ui/separator.tsx";
import { parseNullableNumberFromInput } from "@/service/utils.ts";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import {
  CheckIcon,
  PauseIcon,
  PencilIcon,
  PlusIcon,
  RepeatIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

interface PieceRepeatsTabProps {
  pieceId: string;
  structureVersion: number;
  totalBars: number;
  repeatRules: RepeatRuleDto[];
  pauseRules: PauseRuleDto[];
  canEdit: boolean;
  selectedRepeatId?: string | null;
  selectedVoltaId?: string | null;
  onSelectRepeat?: (id: string) => void;
}

interface DraftVolta {
  key: string;
  id?: string;
  passes: number[];
  startBar: number | null;
  endBar: number | null;
}

function formatVoltaPasses(passes: number[]): string {
  return [...passes]
    .sort((a, b) => a - b)
    .map((p) => `${p}.`)
    .join(", ");
}

function hasCrossingRepeat(
  candidateStart: number,
  candidateEnd: number,
  existing: RepeatRuleDto[],
  ignoreId?: string | null,
): boolean {
  for (const r of existing) {
    if (ignoreId && r.id === ignoreId) continue;
    const disjoint = candidateEnd < r.startBar || r.endBar < candidateStart;
    if (disjoint) continue;
    const sameBounds =
      candidateStart === r.startBar && candidateEnd === r.endBar;
    const candidateContainsR =
      candidateStart <= r.startBar && r.endBar <= candidateEnd;
    const rContainsCandidate =
      r.startBar <= candidateStart && candidateEnd <= r.endBar;
    if (sameBounds || (!candidateContainsR && !rContainsCandidate)) {
      return true;
    }
  }
  return false;
}

export default function PieceRepeatsTab({
  pieceId,
  structureVersion,
  totalBars,
  repeatRules,
  pauseRules,
  canEdit,
  selectedRepeatId = null,
  selectedVoltaId = null,
  onSelectRepeat,
}: Readonly<PieceRepeatsTabProps>) {
  // Repeat form state
  const [editingRepeatId, setEditingRepeatId] = useState<string | null>(null);
  const [isAddingRepeat, setIsAddingRepeat] = useState(false);
  const [repeatStartBar, setRepeatStartBar] = useState<number | null>(1);
  const [repeatEndBar, setRepeatEndBar] = useState<number | null>(
    Math.max(1, totalBars),
  );
  const [repeatCount, setRepeatCount] = useState<number | null>(2);
  const [voltasDraft, setVoltasDraft] = useState<DraftVolta[]>([]);

  // Pause form state
  const [editingPauseId, setEditingPauseId] = useState<string | null>(null);
  const [isAddingPause, setIsAddingPause] = useState(false);
  const [pauseAfterBar, setPauseAfterBar] = useState<number | null>(
    Math.max(1, totalBars),
  );
  const [pauseOnPass, setPauseOnPass] = useState<number | null>(null);

  const resetRepeatForm = () => {
    setEditingRepeatId(null);
    setIsAddingRepeat(false);
    setVoltasDraft([]);
  };

  const resetPauseForm = () => {
    setEditingPauseId(null);
    setIsAddingPause(false);
  };

  const handleAddDraftVolta = () => {
    const count = Math.max(2, repeatCount ?? 2);
    const usedPasses = new Set(voltasDraft.flatMap((v) => v.passes));
    let nextPass = 1;
    while (nextPass <= count && usedPasses.has(nextPass)) {
      nextPass++;
    }
    const rStart = repeatStartBar ?? 1;
    const rEnd = repeatEndBar ?? Math.max(1, totalBars);
    const lastEnd = voltasDraft.reduce(
      (max, v) => Math.max(max, v.endBar ?? rStart),
      rStart - 1,
    );
    const suggestedBar =
      voltasDraft.length === 0 ? rEnd : Math.min(rEnd, lastEnd + 1);

    setVoltasDraft((prev) => [
      ...prev,
      {
        key: crypto.randomUUID(),
        passes: nextPass <= count ? [nextPass] : [],
        startBar: suggestedBar,
        endBar: suggestedBar,
      },
    ]);
  };

  const handleToggleVoltaPass = (voltaKey: string, passNumber: number) => {
    setVoltasDraft((prev) =>
      prev.map((v) => {
        if (v.key === voltaKey) {
          const exists = v.passes.includes(passNumber);
          return {
            ...v,
            passes: exists
              ? v.passes.filter((p) => p !== passNumber)
              : [...v.passes, passNumber].sort((a, b) => a - b),
          };
        }
        // Keep pass assignment unique across voltas
        return {
          ...v,
          passes: v.passes.filter((p) => p !== passNumber),
        };
      }),
    );
  };

  const handleSaveRepeat = () => {
    if (
      !repeatStartBar ||
      !repeatEndBar ||
      !repeatCount ||
      repeatStartBar < 1 ||
      repeatEndBar < repeatStartBar ||
      repeatEndBar > totalBars ||
      repeatCount < 2
    ) {
      toast.error(
        `Valid bar range (1–${totalBars}) and repeat count (>= 2) are required.`,
      );
      return;
    }
    if (
      hasCrossingRepeat(
        repeatStartBar,
        repeatEndBar,
        repeatRules,
        editingRepeatId,
      )
    ) {
      toast.error(
        "Repeats must be disjoint or strictly nested (crossing repeats are not allowed).",
      );
      return;
    }

    const validatedVoltas: VoltaDto[] = [];
    for (const v of voltasDraft) {
      const validPasses = v.passes.filter((p) => p >= 1 && p <= repeatCount);
      if (validPasses.length === 0) {
        toast.error("Each ending must have at least one pass selected.");
        return;
      }
      if (
        !v.startBar ||
        !v.endBar ||
        v.startBar < repeatStartBar ||
        v.endBar > repeatEndBar ||
        v.startBar > v.endBar
      ) {
        toast.error(
          `Ending bars must lie within repeat range ${repeatStartBar}–${repeatEndBar}.`,
        );
        return;
      }
      validatedVoltas.push({
        id: v.id ?? crypto.randomUUID(),
        passes: validPasses,
        startBar: v.startBar,
        endBar: v.endBar,
      });
    }

    for (let i = 0; i < validatedVoltas.length; i++) {
      for (let j = i + 1; j < validatedVoltas.length; j++) {
        const a = validatedVoltas[i];
        const b = validatedVoltas[j];
        if (!(a.endBar < b.startBar || b.endBar < a.startBar)) {
          toast.error("Endings within the same repeat must not overlap.");
          return;
        }
      }
    }

    stompPublishingService.pieceStructureCommand(pieceId, {
      expectedVersion: structureVersion,
      commandType: "UPSERT_REPEAT_RULE",
      ...(editingRepeatId ? { id: editingRepeatId } : {}),
      startBar: repeatStartBar,
      endBar: repeatEndBar,
      repeatCount,
      voltas: validatedVoltas,
    });
    resetRepeatForm();
  };

  const handleSavePause = () => {
    if (!pauseAfterBar || pauseAfterBar < 1 || pauseAfterBar > totalBars) {
      toast.error(`Pause bar must be between 1 and ${totalBars}.`);
      return;
    }
    if (pauseOnPass !== null && pauseOnPass < 1) {
      toast.error("Pass number must be >= 1 when specified.");
      return;
    }

    stompPublishingService.pieceStructureCommand(pieceId, {
      expectedVersion: structureVersion,
      commandType: "UPSERT_PAUSE_RULE",
      ...(editingPauseId ? { id: editingPauseId } : {}),
      afterBar: pauseAfterBar,
      onPass: pauseOnPass,
    });
    resetPauseForm();
  };

  const renderRepeatForm = (submitLabel: string) => {
    const passCount = Math.max(2, repeatCount ?? 2);
    return (
      <Card className="py-3 border-primary/50">
        <CardContent className="space-y-3 px-3">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <Label className="text-xs text-muted-foreground">Start bar</Label>
              <Input
                className="mt-1"
                type="number"
                min={1}
                max={totalBars}
                value={repeatStartBar ?? ""}
                onChange={(e) => {
                  setRepeatStartBar(
                    parseNullableNumberFromInput(e.target.value),
                  );
                }}
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">End bar</Label>
              <Input
                className="mt-1"
                type="number"
                min={repeatStartBar ?? 1}
                max={totalBars}
                value={repeatEndBar ?? ""}
                onChange={(e) => {
                  setRepeatEndBar(parseNullableNumberFromInput(e.target.value));
                }}
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Plays</Label>
              <Input
                className="mt-1"
                type="number"
                min={2}
                value={repeatCount ?? ""}
                onChange={(e) => {
                  setRepeatCount(parseNullableNumberFromInput(e.target.value));
                }}
              />
            </div>
          </div>

          <div className="space-y-2 rounded-md border border-border/60 p-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Endings (Voltas)
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 gap-1 px-2 text-xs"
                onClick={handleAddDraftVolta}
              >
                <PlusIcon className="size-3" />
                Add ending
              </Button>
            </div>

            {voltasDraft.map((volta) => (
              <div
                key={volta.key}
                className="space-y-1.5 rounded bg-muted/40 p-2"
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex flex-wrap items-center gap-1">
                    {Array.from({ length: passCount }, (_, idx) => {
                      const passNum = idx + 1;
                      const active = volta.passes.includes(passNum);
                      return (
                        <button
                          key={passNum}
                          type="button"
                          onClick={() => {
                            handleToggleVoltaPass(volta.key, passNum);
                          }}
                          className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                            active
                              ? "bg-primary text-primary-foreground"
                              : "bg-background text-muted-foreground hover:text-foreground border border-border"
                          }`}
                        >
                          {passNum}.
                        </button>
                      );
                    })}
                  </div>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="h-6 w-6"
                    aria-label="Remove ending"
                    onClick={() => {
                      setVoltasDraft((prev) =>
                        prev.filter((item) => item.key !== volta.key),
                      );
                    }}
                  >
                    <Trash2Icon className="size-3" />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    className="h-7 text-xs"
                    type="number"
                    min={repeatStartBar ?? 1}
                    max={repeatEndBar ?? totalBars}
                    placeholder="Start bar"
                    value={volta.startBar ?? ""}
                    onChange={(e) => {
                      const val = parseNullableNumberFromInput(e.target.value);
                      setVoltasDraft((prev) =>
                        prev.map((item) =>
                          item.key === volta.key
                            ? { ...item, startBar: val }
                            : item,
                        ),
                      );
                    }}
                  />
                  <Input
                    className="h-7 text-xs"
                    type="number"
                    min={volta.startBar ?? repeatStartBar ?? 1}
                    max={repeatEndBar ?? totalBars}
                    placeholder="End bar"
                    value={volta.endBar ?? ""}
                    onChange={(e) => {
                      const val = parseNullableNumberFromInput(e.target.value);
                      setVoltasDraft((prev) =>
                        prev.map((item) =>
                          item.key === volta.key
                            ? { ...item, endBar: val }
                            : item,
                        ),
                      );
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-1">
            <Button size="sm" variant="outline" onClick={resetRepeatForm}>
              <XIcon className="size-3.5" />
            </Button>
            <Button size="sm" onClick={handleSaveRepeat}>
              <CheckIcon className="size-3.5 mr-1" />
              {submitLabel}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderPauseForm = (submitLabel: string) => (
    <Card className="py-3 border-primary/50">
      <CardContent className="space-y-3 px-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label className="text-xs text-muted-foreground">After bar</Label>
            <Input
              className="mt-1"
              type="number"
              min={1}
              max={totalBars}
              value={pauseAfterBar ?? ""}
              onChange={(e) => {
                setPauseAfterBar(parseNullableNumberFromInput(e.target.value));
              }}
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">
              On pass (optional)
            </Label>
            <Input
              className="mt-1"
              type="number"
              min={1}
              placeholder="Every pass"
              value={pauseOnPass ?? ""}
              onChange={(e) => {
                setPauseOnPass(parseNullableNumberFromInput(e.target.value));
              }}
            />
          </div>
        </div>
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="outline" onClick={resetPauseForm}>
            <XIcon className="size-3.5" />
          </Button>
          <Button size="sm" onClick={handleSavePause}>
            <CheckIcon className="size-3.5 mr-1" />
            {submitLabel}
          </Button>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4">
      {/* Repeats */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <RepeatIcon className="size-3.5" />
          Repeats
        </div>

        {repeatRules.length === 0 && !isAddingRepeat && (
          <p className="text-xs text-muted-foreground">
            No repeat ranges yet. Add one here or drag across bars in the
            timeline.
          </p>
        )}

        {repeatRules.map((rule) =>
          editingRepeatId === rule.id ? (
            <div key={rule.id}>{renderRepeatForm("Save repeat")}</div>
          ) : (
            <Card
              key={rule.id}
              data-selected={selectedRepeatId === rule.id || undefined}
              className={
                selectedRepeatId === rule.id
                  ? "py-2 border-primary bg-accent/40 ring-1 ring-primary/50 transition-colors"
                  : "py-2 transition-colors"
              }
            >
              <CardContent className="flex items-center justify-between gap-2 px-3">
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-medium">
                    Bars {rule.startBar}–{rule.endBar}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Play {rule.repeatCount}×
                  </div>
                  {rule.voltas && rule.voltas.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {rule.voltas.map((v) => {
                        const isVoltaSelected = selectedVoltaId === v.id;
                        return (
                          <Badge
                            key={v.id}
                            data-selected={isVoltaSelected || undefined}
                            variant={isVoltaSelected ? "default" : "secondary"}
                            className="text-[10px]"
                          >
                            {formatVoltaPasses(v.passes)} Bars {v.startBar}
                            {v.endBar !== v.startBar ? `–${v.endBar}` : ""}
                          </Badge>
                        );
                      })}
                    </div>
                  )}
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Edit repeat ${rule.startBar}-${rule.endBar}`}
                      onClick={() => {
                        setIsAddingRepeat(false);
                        setEditingRepeatId(rule.id);
                        onSelectRepeat?.(rule.id);
                        setRepeatStartBar(rule.startBar);
                        setRepeatEndBar(rule.endBar);
                        setRepeatCount(rule.repeatCount);
                        setVoltasDraft(
                          (rule.voltas ?? []).map((v) => ({
                            key: v.id,
                            id: v.id,
                            passes: [...v.passes],
                            startBar: v.startBar,
                            endBar: v.endBar,
                          })),
                        );
                      }}
                    >
                      <PencilIcon className="size-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Delete repeat ${rule.startBar}-${rule.endBar}`}
                      onClick={() => {
                        stompPublishingService.pieceStructureCommand(pieceId, {
                          expectedVersion: structureVersion,
                          commandType: "REMOVE_REPEAT_RULE",
                          id: rule.id,
                        });
                      }}
                    >
                      <Trash2Icon className="size-3.5" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ),
        )}

        {isAddingRepeat && renderRepeatForm("Add repeat")}

        {canEdit && !isAddingRepeat && totalBars > 0 && (
          <Button
            className="w-full gap-2"
            variant="outline"
            size="sm"
            onClick={() => {
              setEditingRepeatId(null);
              setIsAddingRepeat(true);
              setRepeatStartBar(1);
              setRepeatEndBar(totalBars);
              setRepeatCount(2);
              setVoltasDraft([]);
            }}
          >
            <PlusIcon className="size-4" />
            Add repeat range
          </Button>
        )}
      </div>

      <Separator />

      {/* Pauses */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <PauseIcon className="size-3.5" />
          Rehearsal pauses
        </div>

        {pauseRules.length === 0 && !isAddingPause && (
          <p className="text-xs text-muted-foreground">
            No pause points configured.
          </p>
        )}

        {pauseRules.map((rule) =>
          editingPauseId === rule.id ? (
            <div key={rule.id}>{renderPauseForm("Save pause")}</div>
          ) : (
            <Card key={rule.id} className="py-2">
              <CardContent className="flex items-center justify-between px-3">
                <div>
                  <div className="text-sm font-medium">
                    Pause after bar {rule.afterBar}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {rule.onPass ? `On pass ${rule.onPass}` : "On every pass"}
                  </div>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Edit pause after bar ${rule.afterBar}`}
                      onClick={() => {
                        setIsAddingPause(false);
                        setEditingPauseId(rule.id);
                        setPauseAfterBar(rule.afterBar);
                        setPauseOnPass(rule.onPass ?? null);
                      }}
                    >
                      <PencilIcon className="size-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Delete pause after bar ${rule.afterBar}`}
                      onClick={() => {
                        stompPublishingService.pieceStructureCommand(pieceId, {
                          expectedVersion: structureVersion,
                          commandType: "REMOVE_PAUSE_RULE",
                          id: rule.id,
                        });
                      }}
                    >
                      <Trash2Icon className="size-3.5" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ),
        )}

        {isAddingPause && renderPauseForm("Add pause")}

        {canEdit && !isAddingPause && totalBars > 0 && (
          <Button
            className="w-full gap-2"
            variant="outline"
            size="sm"
            onClick={() => {
              setEditingPauseId(null);
              setIsAddingPause(true);
              setPauseAfterBar(totalBars);
              setPauseOnPass(null);
            }}
          >
            <PlusIcon className="size-4" />
            Add pause point
          </Button>
        )}
      </div>
    </div>
  );
}
