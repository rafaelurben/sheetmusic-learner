/*
 * (C) 2026. - Rafael Urben
 */
import { useState } from "react";
import type { PauseRuleDto, RepeatRuleDto } from "@/api/generated/openapi";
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
}: Readonly<PieceRepeatsTabProps>) {
  // Repeat form state
  const [editingRepeatId, setEditingRepeatId] = useState<string | null>(null);
  const [isAddingRepeat, setIsAddingRepeat] = useState(false);
  const [repeatStartBar, setRepeatStartBar] = useState<number | null>(1);
  const [repeatEndBar, setRepeatEndBar] = useState<number | null>(
    Math.max(1, totalBars),
  );
  const [repeatCount, setRepeatCount] = useState<number | null>(2);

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
  };

  const resetPauseForm = () => {
    setEditingPauseId(null);
    setIsAddingPause(false);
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

    stompPublishingService.pieceStructureCommand(pieceId, {
      expectedVersion: structureVersion,
      commandType: "UPSERT_REPEAT_RULE",
      payload: {
        ...(editingRepeatId ? { id: editingRepeatId } : {}),
        startBar: repeatStartBar,
        endBar: repeatEndBar,
        repeatCount,
        voltas: [],
      },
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
      payload: {
        ...(editingPauseId ? { id: editingPauseId } : {}),
        afterBar: pauseAfterBar,
        onPass: pauseOnPass,
      },
    });
    resetPauseForm();
  };

  const renderRepeatForm = (submitLabel: string) => (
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
                setRepeatStartBar(parseNullableNumberFromInput(e.target.value));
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
            No repeat ranges yet. Add one here or select multiple lines in the
            Sections tab.
          </p>
        )}

        {repeatRules.map((rule) =>
          editingRepeatId === rule.id ? (
            <div key={rule.id}>{renderRepeatForm("Save repeat")}</div>
          ) : (
            <Card key={rule.id} className="py-2">
              <CardContent className="flex items-center justify-between px-3">
                <div>
                  <div className="text-sm font-medium">
                    Bars {rule.startBar}–{rule.endBar}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Play {rule.repeatCount}×
                  </div>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Edit repeat ${rule.startBar}-${rule.endBar}`}
                      onClick={() => {
                        setIsAddingRepeat(false);
                        setEditingRepeatId(rule.id);
                        setRepeatStartBar(rule.startBar);
                        setRepeatEndBar(rule.endBar);
                        setRepeatCount(rule.repeatCount);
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
                          payload: { id: rule.id },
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
                          payload: { id: rule.id },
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
