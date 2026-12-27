/*
 * (C) 2026. - Rafael Urben
 */
import { useState } from "react";
import type { PieceStructureDto } from "@/api/generated/openapi";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shadcn/components/ui/card.tsx";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import { Switch } from "@/shadcn/components/ui/switch.tsx";
import { ScrollArea } from "@/shadcn/components/ui/scroll-area.tsx";
import { usePieceStore } from "@/zustand/pieceStore.ts";
import PieceSectionsCard from "@/pages/piece/sections/PieceSectionsCard.tsx";
import PieceMeterTab from "@/pages/piece/structure/PieceMeterTab.tsx";
import PieceRepeatsTab from "@/pages/piece/structure/PieceRepeatsTab.tsx";
import PieceTempoTab from "@/pages/piece/structure/PieceTempoTab.tsx";
import BarShiftDialog from "@/pages/piece/structure/BarShiftDialog.tsx";
import { ArrowLeftRightIcon } from "lucide-react";

type InspectorTab = "sections" | "tempo" | "repeats" | "meter";

interface PieceStructureInspectorProps {
  pieceId: string;
  structure: PieceStructureDto;
  canEdit: boolean;
}

export default function PieceStructureInspector({
  pieceId,
  structure,
  canEdit,
}: Readonly<PieceStructureInspectorProps>) {
  const [activeTab, setActiveTab] = useState<InspectorTab>("sections");
  const [isEditMode, setIsEditMode] = useState(false);
  const [isBarShiftOpen, setIsBarShiftOpen] = useState(false);
  const setEditingSectionId = usePieceStore(
    (state) => state.setEditingSectionId,
  );
  const setSectionForm = usePieceStore((state) => state.setSectionForm);

  const effectiveCanEdit = canEdit && isEditMode;

  const tabs: { id: InspectorTab; label: string; count?: number }[] = [
    { id: "sections", label: "Sections", count: structure.sections.length },
    { id: "tempo", label: "Tempo", count: structure.tempoEvents.length },
    {
      id: "repeats",
      label: "Repeats",
      count: structure.repeatRules.length + structure.pauseRules.length,
    },
    { id: "meter", label: "Meter", count: structure.meterChanges.length },
  ];

  return (
    <Card className="flex min-h-0 flex-1 flex-col gap-2">
      <CardHeader className="pb-1">
        <div className="flex items-center gap-2">
          <CardTitle>Structure</CardTitle>
          <Badge variant="secondary">{structure.totalBars} bars</Badge>
        </div>
        {canEdit && (
          <CardAction>
            <div className="flex items-center gap-3">
              {isEditMode && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5 text-xs"
                  onClick={() => {
                    setIsBarShiftOpen(true);
                  }}
                  title="Insert or delete bars"
                >
                  <ArrowLeftRightIcon className="size-3.5" />
                  Bars
                </Button>
              )}
              <div className="flex items-center gap-1.5">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="piece-structure-edit-mode"
                >
                  Edit
                </Label>
                <Switch
                  id="piece-structure-edit-mode"
                  checked={isEditMode}
                  onCheckedChange={(checked) => {
                    setIsEditMode(checked);
                    if (!checked) {
                      setEditingSectionId(null);
                      setSectionForm(null);
                    }
                  }}
                />
              </div>
            </div>
          </CardAction>
        )}

        <div
          className="col-span-full mt-2 grid grid-cols-4 gap-1 rounded-md bg-muted p-1"
          role="tablist"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`rounded px-1 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => {
                setActiveTab(tab.id);
              }}
            >
              {tab.label}
              {tab.count !== undefined && tab.count > 0
                ? ` (${tab.count})`
                : ""}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {activeTab === "sections" ? (
          <PieceSectionsCard
            sections={structure.sections}
            canEdit={canEdit}
            isEditMode={isEditMode}
            embedded={true}
          />
        ) : (
          <ScrollArea className="h-full pr-2">
            {activeTab === "meter" && (
              <PieceMeterTab
                pieceId={pieceId}
                structureVersion={structure.version}
                totalBars={structure.totalBars}
                meterChanges={structure.meterChanges}
                canEdit={effectiveCanEdit}
              />
            )}
            {activeTab === "tempo" && (
              <PieceTempoTab
                pieceId={pieceId}
                structure={structure}
                canEdit={effectiveCanEdit}
              />
            )}
            {activeTab === "repeats" && (
              <PieceRepeatsTab
                pieceId={pieceId}
                structureVersion={structure.version}
                totalBars={structure.totalBars}
                repeatRules={structure.repeatRules}
                pauseRules={structure.pauseRules}
                canEdit={effectiveCanEdit}
              />
            )}
          </ScrollArea>
        )}
      </CardContent>

      <BarShiftDialog
        open={isBarShiftOpen}
        onOpenChange={setIsBarShiftOpen}
        pieceId={pieceId}
        structureVersion={structure.version}
        totalBars={structure.totalBars}
      />
    </Card>
  );
}
