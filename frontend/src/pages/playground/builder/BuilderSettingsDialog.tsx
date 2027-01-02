/*
 * (C) 2026. - Rafael Urben
 */

import { useTranslation } from "react-i18next";
import { Button } from "@/shadcn/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/components/ui/dialog.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shadcn/components/ui/select.tsx";
import { Switch } from "@/shadcn/components/ui/switch.tsx";
import { DrumIcon, TimerIcon, Volume2Icon } from "lucide-react";
import type { BaseDuration } from "./types.ts";
import type { BarsPerLineOption } from "./NotePaletteToolbar.tsx";

interface BuilderSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  enableDrums: boolean;
  onEnableDrumsChange: (enabled: boolean) => void;
  enableMetronome: boolean;
  onEnableMetronomeChange: (enabled: boolean) => void;
  countIn: boolean;
  onCountInChange: (enabled: boolean) => void;
  gridSubdivision: BaseDuration;
  onGridSubdivisionChange: (sub: BaseDuration) => void;
  showGridlines: boolean;
  onShowGridlinesChange: (show: boolean) => void;
  barsPerLine: BarsPerLineOption;
  onBarsPerLineChange: (option: BarsPerLineOption) => void;
}

export default function BuilderSettingsDialog({
  open,
  onOpenChange,
  enableDrums,
  onEnableDrumsChange,
  enableMetronome,
  onEnableMetronomeChange,
  countIn,
  onCountInChange,
  gridSubdivision,
  onGridSubdivisionChange,
  showGridlines,
  onShowGridlinesChange,
  barsPerLine,
  onBarsPerLineChange,
}: Readonly<BuilderSettingsDialogProps>) {
  const { t } = useTranslation(["playground", "common"]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("playground:builder.settings.title")}</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-6 py-2 sm:grid-cols-2">
          {/* Column 1: Playback / Metronome */}
          <div className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("playground:builder.settings.playbackSection")}
            </h3>

            <div className="flex items-center justify-between gap-3">
              <Label
                htmlFor="builder-settings-drums"
                className="flex items-center gap-2 text-sm"
              >
                <DrumIcon className="size-4 text-muted-foreground" />
                <span>{t("playground:builder.playback.drums")}</span>
              </Label>
              <Switch
                id="builder-settings-drums"
                checked={enableDrums}
                onCheckedChange={onEnableDrumsChange}
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <Label
                htmlFor="builder-settings-metronome"
                className="flex items-center gap-2 text-sm"
              >
                <Volume2Icon className="size-4 text-muted-foreground" />
                <span>{t("playground:builder.playback.metronome")}</span>
              </Label>
              <Switch
                id="builder-settings-metronome"
                checked={enableMetronome}
                onCheckedChange={onEnableMetronomeChange}
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <Label
                htmlFor="builder-settings-count-in"
                className="flex items-center gap-2 text-sm"
              >
                <TimerIcon className="size-4 text-muted-foreground" />
                <span>{t("playground:builder.playback.countIn")}</span>
              </Label>
              <Switch
                id="builder-settings-count-in"
                checked={countIn}
                onCheckedChange={onCountInChange}
              />
            </div>
          </div>

          {/* Column 2: Display */}
          <div className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("playground:builder.settings.displaySection")}
            </h3>

            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="builder-settings-gridlines" className="text-sm">
                {t("playground:builder.view.gridlines")}
              </Label>
              <Switch
                id="builder-settings-gridlines"
                checked={showGridlines}
                onCheckedChange={onShowGridlinesChange}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="builder-settings-grid-snap" className="text-sm">
                {t("playground:builder.view.grid")}
              </Label>
              <Select
                value={String(gridSubdivision)}
                onValueChange={(v) => {
                  onGridSubdivisionChange(Number(v) as BaseDuration);
                }}
              >
                <SelectTrigger
                  id="builder-settings-grid-snap"
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="4">1/4</SelectItem>
                  <SelectItem value="8">1/8</SelectItem>
                  <SelectItem value="16">1/16</SelectItem>
                  <SelectItem value="32">1/32</SelectItem>
                  <SelectItem value="64">1/64</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="builder-settings-bars-per-line"
                className="text-sm"
              >
                {t("playground:builder.view.wrap")}
              </Label>
              <Select
                value={barsPerLine}
                onValueChange={(v) => {
                  onBarsPerLineChange(v as BarsPerLineOption);
                }}
              >
                <SelectTrigger
                  id="builder-settings-bars-per-line"
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">
                    {t("playground:builder.view.barsCount", { count: 2 })}
                  </SelectItem>
                  <SelectItem value="4">
                    {t("playground:builder.view.barsCount", { count: 4 })}
                  </SelectItem>
                  <SelectItem value="6">
                    {t("playground:builder.view.barsCount", { count: 6 })}
                  </SelectItem>
                  <SelectItem value="8">
                    {t("playground:builder.view.barsCount", { count: 8 })}
                  </SelectItem>
                  <SelectItem value="scroll">
                    {t("playground:builder.view.continuous")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t("common:actions.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
