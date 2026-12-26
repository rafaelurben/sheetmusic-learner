/*
 * (C) 2026. - Rafael Urben
 */
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/shadcn/components/ui/card.tsx";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Switch } from "@/shadcn/components/ui/switch.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import type { SectionDto } from "@/api/generated/openapi";
import { RepeatIcon, SquarePlusIcon } from "lucide-react";
import type { DragEvent } from "react";
import { useState } from "react";
import PieceSectionItem from "@/pages/piece/sections/PieceSectionItem.tsx";
import {
  buildSectionPayloadFromForm,
  type SectionFormState,
  UNASSIGNED_SCORE_SHEET_VALUE,
} from "@/pages/piece/sections/PieceSectionFormUtils.ts";
import { usePieceStore } from "@/zustand/pieceStore.ts";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import { ScrollArea } from "@/shadcn/components/ui/scroll-area.tsx";

interface PieceSectionsCardProps {
  sections: SectionDto[];
  canEdit: boolean;
  embedded?: boolean;
}

export default function PieceSectionsCard({
  sections,
  canEdit,
  embedded = false,
}: Readonly<PieceSectionsCardProps>) {
  const [isEditMode, setIsEditMode] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [draggedSectionId, setDraggedSectionId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [selectedSectionIds, setSelectedSectionIds] = useState<string[]>([]);
  const piece = usePieceStore((state) => state.piece);
  const editingSectionId = usePieceStore((state) => state.editingSectionId);
  const setEditingSectionId = usePieceStore(
    (state) => state.setEditingSectionId,
  );
  const sectionForm = usePieceStore((state) => state.sectionForm);
  const setSectionForm = usePieceStore((state) => state.setSectionForm);

  const structureVersion = piece.structure.version;
  const sortedSections = [...sections].sort(
    (left, right) => left.position - right.position,
  );
  const canReorder = canEdit && isEditMode && sectionForm === null;
  const showAddButton = canEdit && (isEditMode || sections.length === 0);
  const nextStartBar =
    sortedSections.length > 0
      ? Math.max(...sortedSections.map((s) => s.endBar)) + 1
      : 1;

  const createDefaultForm = (): SectionFormState => ({
    position: sortedSections.length,
    name: `Line ${sortedSections.length + 1}`,
    startBar: nextStartBar,
    endBar: nextStartBar + 3,
    scoreSheetId: UNASSIGNED_SCORE_SHEET_VALUE,
    posX1: 0,
    posY1: 0,
    posX2: 1,
    posY2: 1,
  });

  const handleStartCreate = () => {
    setEditingSectionId(null);
    setIsCreating(true);
    setSectionForm(createDefaultForm());
  };

  const handleSaveCreate = (form: SectionFormState) => {
    const payload = buildSectionPayloadFromForm(form);
    if (!payload) return;
    stompPublishingService.pieceStructureCommand(piece.id, {
      expectedVersion: structureVersion,
      commandType: "UPSERT_SECTION",
      payload: { ...payload },
    });
    setIsCreating(false);
    setSectionForm(null);
  };

  const handleStartEdit = (section: SectionDto) => {
    setIsCreating(false);
    setEditingSectionId(section.id);
    setSectionForm({
      position: section.position,
      name: section.name,
      startBar: section.startBar,
      endBar: section.endBar,
      scoreSheetId: section.scoreSheetId ?? UNASSIGNED_SCORE_SHEET_VALUE,
      posX1: section.posX1,
      posY1: section.posY1,
      posX2: section.posX2,
      posY2: section.posY2,
    });
  };

  const handleDuplicate = (section: SectionDto) => {
    const span = Math.max(1, section.endBar - section.startBar + 1);
    const dupStart = nextStartBar;
    stompPublishingService.pieceStructureCommand(piece.id, {
      expectedVersion: structureVersion,
      commandType: "UPSERT_SECTION",
      payload: {
        position: section.position + 1,
        name: `${section.name} copy`.slice(0, 25),
        startBar: dupStart,
        endBar: dupStart + span - 1,
        scoreSheetId: section.scoreSheetId ?? null,
        posX1: section.posX1,
        posY1: section.posY1,
        posX2: section.posX2,
        posY2: section.posY2,
      },
    });
  };

  const handleDrop = (
    event: DragEvent<HTMLDivElement>,
    targetSectionId: string,
  ) => {
    event.preventDefault();
    if (!draggedSectionId || draggedSectionId === targetSectionId) {
      setDraggedSectionId(null);
      setDropTargetId(null);
      return;
    }

    const ids = sortedSections.map((s) => s.id);
    const fromIndex = ids.indexOf(draggedSectionId);
    const toIndex = ids.indexOf(targetSectionId);
    if (fromIndex < 0 || toIndex < 0) return;

    ids.splice(fromIndex, 1);
    ids.splice(toIndex, 0, draggedSectionId);

    stompPublishingService.pieceStructureCommand(piece.id, {
      expectedVersion: structureVersion,
      commandType: "REORDER_SECTIONS",
      payload: { sectionIds: ids },
    });
    setDraggedSectionId(null);
    setDropTargetId(null);
  };

  const toggleSectionSelected = (sectionId: string) => {
    setSelectedSectionIds((prev) =>
      prev.includes(sectionId)
        ? prev.filter((id) => id !== sectionId)
        : [...prev, sectionId],
    );
  };

  const handleRepeatSelected = () => {
    const selected = sortedSections.filter((s) =>
      selectedSectionIds.includes(s.id),
    );
    if (selected.length === 0) return;
    const startBar = Math.min(...selected.map((s) => s.startBar));
    const endBar = Math.max(...selected.map((s) => s.endBar));
    stompPublishingService.pieceStructureCommand(piece.id, {
      expectedVersion: structureVersion,
      commandType: "UPSERT_REPEAT_RULE",
      payload: {
        startBar,
        endBar,
        repeatCount: 2,
        voltas: [],
      },
    });
    setSelectedSectionIds([]);
  };

  const draftNewSection: SectionDto = {
    id: "__new__",
    position: sortedSections.length,
    name: sectionForm?.name ?? "",
    startBar: sectionForm?.startBar ?? nextStartBar,
    endBar: sectionForm?.endBar ?? nextStartBar + 3,
    scoreSheetId: null,
    posX1: 0,
    posY1: 0,
    posX2: 1,
    posY2: 1,
  };

  const bodyContent = (
    <>
      {embedded && canEdit && sections.length > 0 && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            {isEditMode && selectedSectionIds.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                className="h-7 gap-1.5 text-xs"
                onClick={handleRepeatSelected}
              >
                <RepeatIcon className="size-3.5" />
                Repeat selected ({selectedSectionIds.length}) 2×
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Label
              className="text-xs text-muted-foreground"
              htmlFor="piece-sections-edit-mode"
            >
              Edit
            </Label>
            <Switch
              id="piece-sections-edit-mode"
              checked={isEditMode}
              onCheckedChange={(checked) => {
                setIsEditMode(checked);
                if (!checked) {
                  setEditingSectionId(null);
                  setIsCreating(false);
                  setSectionForm(null);
                  setSelectedSectionIds([]);
                }
              }}
            />
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-hidden">
        <ScrollArea className="h-full pr-2">
          <div className="space-y-2">
            {sortedSections.length === 0 && !isCreating && (
              <p className="text-sm text-muted-foreground">
                No sections yet. Add your first section to define bars and score
                highlights.
              </p>
            )}

            {sortedSections.map((section) => (
              <PieceSectionItem
                key={section.id}
                section={section}
                canEdit={canEdit}
                isEditMode={isEditMode}
                isEditing={editingSectionId === section.id}
                sectionForm={sectionForm}
                scoreSheets={piece.scoreSheets}
                setSectionForm={setSectionForm}
                isDraggable={canReorder}
                isDragging={draggedSectionId === section.id}
                isDropTarget={dropTargetId === section.id}
                isSelected={selectedSectionIds.includes(section.id)}
                onToggleSelect={
                  canEdit && isEditMode && sectionForm === null
                    ? () => {
                        toggleSectionSelected(section.id);
                      }
                    : undefined
                }
                onDragStart={() => {
                  setDraggedSectionId(section.id);
                }}
                onDragEnd={() => {
                  setDraggedSectionId(null);
                  setDropTargetId(null);
                }}
                onDragOver={(event) => {
                  if (!canReorder) return;
                  event.preventDefault();
                  setDropTargetId(section.id);
                }}
                onDrop={(event) => {
                  handleDrop(event, section.id);
                }}
                onStartEdit={() => {
                  handleStartEdit(section);
                }}
                onDuplicate={() => {
                  handleDuplicate(section);
                }}
                onCancelEdit={() => {
                  setEditingSectionId(null);
                  setSectionForm(null);
                }}
              />
            ))}

            {isCreating && sectionForm && (
              <PieceSectionItem
                section={draftNewSection}
                canEdit={canEdit}
                isEditMode={true}
                isEditing={true}
                isNewSection={true}
                sectionForm={sectionForm}
                scoreSheets={piece.scoreSheets}
                setSectionForm={setSectionForm}
                onSaveCreate={handleSaveCreate}
                onCancelEdit={() => {
                  setIsCreating(false);
                  setSectionForm(null);
                }}
              />
            )}
          </div>
        </ScrollArea>
      </div>

      {showAddButton && !isCreating && (
        <div className={embedded ? "pt-2" : ""}>
          <Button
            className="w-full gap-2"
            variant="outline"
            size={embedded ? "sm" : "default"}
            onClick={handleStartCreate}
          >
            <SquarePlusIcon className="size-4" />
            Add section
          </Button>
        </div>
      )}
    </>
  );

  if (embedded) {
    return <div className="flex min-h-0 flex-1 flex-col">{bodyContent}</div>;
  }

  return (
    <Card className="flex min-h-0 flex-1 flex-col gap-2">
      <CardHeader>
        <CardTitle>Sections</CardTitle>
        {canEdit && sections.length > 0 && (
          <CardAction>
            <div className="flex items-center gap-2">
              <Label
                className="text-sm text-muted-foreground"
                htmlFor="piece-sections-edit-mode"
              >
                Edit
              </Label>
              <Switch
                id="piece-sections-edit-mode"
                checked={isEditMode}
                onCheckedChange={(checked) => {
                  setIsEditMode(checked);
                  if (!checked) {
                    setEditingSectionId(null);
                    setIsCreating(false);
                    setSectionForm(null);
                  }
                }}
              />
            </div>
          </CardAction>
        )}
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {bodyContent}
      </CardContent>
      <CardFooter className="hidden" />
    </Card>
  );
}
