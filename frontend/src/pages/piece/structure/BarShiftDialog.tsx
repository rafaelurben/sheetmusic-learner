/*
 * (C) 2026. - Rafael Urben
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shadcn/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/components/ui/dialog.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import { parseNullableNumberFromInput } from "@/service/utils.ts";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import type { PieceStructureCommandRequestDto } from "@/interfaces/async/request/piece/PieceStructureCommandRequestDto.ts";
import { toast } from "sonner";

interface BarShiftDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pieceId: string;
  structureVersion: number;
  totalBars: number;
  onCommand?: (command: PieceStructureCommandRequestDto) => void;
}

export default function BarShiftDialog({
  open,
  onOpenChange,
  pieceId,
  structureVersion,
  totalBars,
  onCommand,
}: Readonly<BarShiftDialogProps>) {
  const { t } = useTranslation(["piece", "common"]);
  const [mode, setMode] = useState<"INSERT_BARS" | "DELETE_BARS">(
    "INSERT_BARS",
  );
  const [atBar, setAtBar] = useState<number | null>(1);
  const [count, setCount] = useState<number | null>(1);

  const handleSubmit = () => {
    if (!atBar || !count || atBar < 1 || count < 1) {
      toast.error(t("structure.barShift.invalidInput"));
      return;
    }
    if (mode === "INSERT_BARS" && atBar > totalBars + 1) {
      toast.error(
        t("structure.barShift.insertRangeError", { max: totalBars + 1 }),
      );
      return;
    }
    if (mode === "DELETE_BARS" && atBar + count - 1 > totalBars) {
      toast.error(t("structure.barShift.deleteRangeError", { totalBars }));
      return;
    }

    const command: PieceStructureCommandRequestDto = {
      expectedVersion: structureVersion,
      commandType: mode,
      atBar,
      count,
    };
    if (onCommand) {
      onCommand(command);
    } else {
      stompPublishingService.pieceStructureCommand(pieceId, command);
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("structure.barShift.title")}</DialogTitle>
          <DialogDescription>
            {t("structure.barShift.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={mode === "INSERT_BARS" ? "default" : "outline"}
              onClick={() => {
                setMode("INSERT_BARS");
              }}
            >
              {t("structure.barShift.insertBars")}
            </Button>
            <Button
              type="button"
              variant={mode === "DELETE_BARS" ? "destructive" : "outline"}
              disabled={totalBars === 0}
              onClick={() => {
                setMode("DELETE_BARS");
              }}
            >
              {t("structure.barShift.deleteBars")}
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="bar-shift-at-bar" className="text-xs">
                {mode === "INSERT_BARS"
                  ? t("structure.barShift.beforeBar")
                  : t("structure.barShift.startingAtBar")}
              </Label>
              <Input
                id="bar-shift-at-bar"
                className="mt-1"
                type="number"
                min={1}
                max={mode === "INSERT_BARS" ? totalBars + 1 : totalBars}
                value={atBar ?? ""}
                onChange={(e) => {
                  setAtBar(parseNullableNumberFromInput(e.target.value));
                }}
              />
            </div>
            <div>
              <Label htmlFor="bar-shift-count" className="text-xs">
                {t("structure.barShift.numberOfBars")}
              </Label>
              <Input
                id="bar-shift-count"
                className="mt-1"
                type="number"
                min={1}
                max={mode === "DELETE_BARS" ? Math.max(1, totalBars) : 200}
                value={count ?? ""}
                onChange={(e) => {
                  setCount(parseNullableNumberFromInput(e.target.value));
                }}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t("common:actions.cancel")}
          </Button>
          <Button
            variant={mode === "DELETE_BARS" ? "destructive" : "default"}
            onClick={handleSubmit}
          >
            {mode === "INSERT_BARS"
              ? t("structure.barShift.insert")
              : t("common:actions.delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
