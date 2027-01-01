/*
 * (C) 2026. - Rafael Urben
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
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
import PieceSectionsTab from "@/pages/piece/structure/PieceSectionsTab.tsx";
import PieceMeterTab from "@/pages/piece/structure/PieceMeterTab.tsx";
import PieceRepeatsTab from "@/pages/piece/structure/PieceRepeatsTab.tsx";
import PieceTempoTab from "@/pages/piece/structure/PieceTempoTab.tsx";
import BarShiftDialog from "@/pages/piece/structure/BarShiftDialog.tsx";
import {
  getInspectorTabForSelection,
  type InspectorTab,
  type TimelineSelection,
} from "@/pages/piece/structure/timelineSelection.ts";
import type { PieceStructureCommandRequestDto } from "@/interfaces/async/request/piece/PieceStructureCommandRequestDto.ts";
import { ArrowLeftRightIcon } from "lucide-react";

interface PieceStructureInspectorProps {
  pieceId: string;
  structure: PieceStructureDto;
  canEdit: boolean;
  showSectionsTab?: boolean;
  defaultEditMode?: boolean;
  selectedElement?: TimelineSelection | null;
  onSelectElement?: (selection: TimelineSelection) => void;
  onClearSelection?: () => void;
  onCommand?: (command: PieceStructureCommandRequestDto) => void;
}

export default function PieceStructureInspector({
  pieceId,
  structure,
  canEdit,
  showSectionsTab = true,
  defaultEditMode = false,
  selectedElement = null,
  onSelectElement,
  onClearSelection,
  onCommand,
}: Readonly<PieceStructureInspectorProps>) {
  const { t } = useTranslation(["piece", "common"]);
  const [manualTab, setManualTab] = useState<InspectorTab>(
    showSectionsTab ? "sections" : "meter",
  );
  const [isEditMode, setIsEditMode] = useState(defaultEditMode);
  const [isBarShiftOpen, setIsBarShiftOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const setEditingSectionId = usePieceStore(
    (state) => state.setEditingSectionId,
  );
  const setSectionForm = usePieceStore((state) => state.setSectionForm);

  const resolvedSelectedTab = selectedElement
    ? getInspectorTabForSelection(selectedElement)
    : null;
  const activeTab: InspectorTab =
    resolvedSelectedTab &&
    (showSectionsTab || resolvedSelectedTab !== "sections")
      ? resolvedSelectedTab
      : !showSectionsTab && manualTab === "sections"
        ? "meter"
        : manualTab;

  useEffect(() => {
    if (!selectedElement) return;
    const selectedNode = contentRef.current?.querySelector<HTMLElement>(
      '[data-selected="true"]',
    );
    if (selectedNode && typeof selectedNode.scrollIntoView === "function") {
      selectedNode.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [selectedElement]);

  const effectiveCanEdit = canEdit && isEditMode;

  const tabs: { id: InspectorTab; label: string; count?: number }[] = [
    ...(showSectionsTab
      ? [
          {
            id: "sections" as const,
            label: t("structure.tabs.sections"),
            count: structure.sections.length,
          },
        ]
      : []),
    {
      id: "tempo",
      label: t("structure.tabs.tempo"),
      count: structure.tempoEvents.length,
    },
    {
      id: "repeats",
      label: t("structure.tabs.repeats"),
      count: structure.repeatRules.length + structure.pauseRules.length,
    },
    {
      id: "meter",
      label: t("structure.tabs.meter"),
      count: structure.meterChanges.length,
    },
  ];

  return (
    <Card className="flex min-h-0 flex-1 flex-col gap-2">
      <CardHeader className="pb-1">
        <div className="flex items-center gap-2">
          <CardTitle>{t("structure.title")}</CardTitle>
          <Badge variant="secondary">
            {t("structure.barCount", { count: structure.totalBars })}
          </Badge>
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
                  title={t("structure.barShift.title")}
                >
                  <ArrowLeftRightIcon className="size-3.5" />
                  {t("structure.fields.bars")}
                </Button>
              )}
              <div className="flex items-center gap-1.5">
                <Label
                  className="text-xs text-muted-foreground"
                  htmlFor="piece-structure-edit-mode"
                >
                  {t("common:actions.edit")}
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
          className={`col-span-full mt-2 grid gap-1 rounded-md bg-muted p-1 ${
            showSectionsTab ? "grid-cols-4" : "grid-cols-3"
          }`}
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
                onClearSelection?.();
                setManualTab(tab.id);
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

      <CardContent
        ref={contentRef}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        {activeTab === "sections" ? (
          <PieceSectionsTab
            sections={structure.sections}
            canEdit={canEdit}
            isEditMode={isEditMode}
            selectedSectionId={
              selectedElement?.type === "section" ? selectedElement.id : null
            }
            onSelectSection={(id) => {
              onSelectElement?.({ type: "section", id });
            }}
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
                selectedMeterId={
                  selectedElement?.type === "meter" ? selectedElement.id : null
                }
                onSelectMeter={(id) => {
                  onSelectElement?.({ type: "meter", id });
                }}
                onCommand={onCommand}
              />
            )}
            {activeTab === "tempo" && (
              <PieceTempoTab
                pieceId={pieceId}
                structure={structure}
                canEdit={effectiveCanEdit}
                selectedTempoId={
                  selectedElement?.type === "tempo" ? selectedElement.id : null
                }
                onSelectTempo={(id) => {
                  onSelectElement?.({ type: "tempo", id });
                }}
                onCommand={onCommand}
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
                selectedRepeatId={
                  selectedElement?.type === "repeat"
                    ? selectedElement.id
                    : selectedElement?.type === "volta"
                      ? selectedElement.repeatRuleId
                      : null
                }
                selectedVoltaId={
                  selectedElement?.type === "volta" ? selectedElement.id : null
                }
                onSelectRepeat={(id) => {
                  onSelectElement?.({ type: "repeat", id });
                }}
                onCommand={onCommand}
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
        onCommand={onCommand}
      />
    </Card>
  );
}
