/*
 * (C) 2026. - Rafael Urben
 */
import type { ScoreSheetDto, SectionDto } from "@/api/generated/openapi";
import {
  buildSectionPayloadFromForm,
  type SectionFormState,
  UNASSIGNED_SCORE_SHEET_VALUE,
} from "@/pages/piece/structure/PieceSectionFormUtils.ts";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Card, CardContent } from "@/shadcn/components/ui/card.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import { cn } from "@/shadcn/lib/utils.ts";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shadcn/components/ui/select.tsx";
import { usePieceStore } from "@/zustand/pieceStore.ts";
import {
  CheckIcon,
  CopyIcon,
  GripVerticalIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import type { Dispatch, DragEvent, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { parseNullableNumberFromInput } from "@/service/utils.ts";
import { ButtonGroup } from "@/shadcn/components/ui/button-group.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shadcn/components/ui/dropdown-menu.tsx";

interface PieceSectionItemProps {
  section: SectionDto;
  canEdit: boolean;
  isEditMode?: boolean;
  isEditing: boolean;
  isSelected?: boolean;
  isNewSection?: boolean;
  sectionForm: SectionFormState | null;
  scoreSheets: ScoreSheetDto[];
  setSectionForm: Dispatch<SetStateAction<SectionFormState | null>>;
  isDraggable?: boolean;
  isDragging?: boolean;
  isDropTarget?: boolean;
  onDragStart?: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd?: () => void;
  onDragOver?: (event: DragEvent<HTMLDivElement>) => void;
  onDrop?: (event: DragEvent<HTMLDivElement>) => void;
  onSaveCreate?: (form: SectionFormState) => void;
  onStartEdit?: () => void;
  onDuplicate?: () => void;
  onCancelEdit: () => void;
}

export default function PieceSectionItem({
  section,
  canEdit,
  isEditMode = false,
  isEditing,
  isSelected = false,
  isNewSection = false,
  sectionForm,
  scoreSheets,
  setSectionForm,
  isDraggable = false,
  isDragging = false,
  isDropTarget = false,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onSaveCreate,
  onStartEdit,
  onDuplicate,
  onCancelEdit,
}: Readonly<PieceSectionItemProps>) {
  const { t } = useTranslation(["piece", "common"]);
  const pieceId = usePieceStore((state) => state.piece.id);
  const structureVersion = usePieceStore(
    (state) => state.piece.structure.version,
  );

  const updateEditingForm = (patch: Partial<SectionFormState>) => {
    if (!sectionForm) return;
    setSectionForm({
      ...sectionForm,
      ...patch,
    });
  };

  const handleSaveEditedSection = () => {
    if (!sectionForm) return;

    if (isNewSection) {
      onSaveCreate?.(sectionForm);
      return;
    }

    if (!section.id) return;

    const payload = buildSectionPayloadFromForm(sectionForm, section.id);
    if (!payload) return;

    stompPublishingService.pieceStructureCommand(pieceId, {
      expectedVersion: structureVersion,
      commandType: "UPSERT_SECTION",
      ...payload,
    });
    onCancelEdit();
  };

  const handleRemoveSection = () => {
    if (!section.id) return;
    stompPublishingService.pieceStructureCommand(pieceId, {
      expectedVersion: structureVersion,
      commandType: "REMOVE_SECTION",
      id: section.id,
    });
  };

  const barCount = Math.max(1, section.endBar - section.startBar + 1);
  const formBarCount =
    sectionForm &&
    sectionForm.startBar !== null &&
    sectionForm.endBar !== null &&
    sectionForm.endBar >= sectionForm.startBar
      ? sectionForm.endBar - sectionForm.startBar + 1
      : null;

  const assignedSheet = scoreSheets.find((s) => s.id === section.scoreSheetId);

  if (isEditing && sectionForm) {
    return (
      <Card className="py-3 border-primary/50">
        <CardContent className="space-y-3 px-3">
          <div className="flex items-center justify-between gap-2">
            <Input
              value={sectionForm.name}
              maxLength={25}
              placeholder={t("structure.sections.namePlaceholder")}
              onChange={(event) => {
                updateEditingForm({ name: event.target.value });
              }}
            />
            <ButtonGroup>
              <Button
                size="icon-sm"
                variant="default"
                onClick={handleSaveEditedSection}
                title={t("structure.sections.saveTitle")}
              >
                <CheckIcon className="size-4" />
              </Button>
              <Button
                size="icon-sm"
                variant="outline"
                onClick={onCancelEdit}
                title={t("common:actions.cancel")}
              >
                <XIcon className="size-4" />
              </Button>
            </ButtonGroup>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <Label className="text-xs text-muted-foreground">
                {t("structure.fields.startBar")}
              </Label>
              <Input
                className="mt-1"
                type="number"
                min={1}
                step={1}
                value={sectionForm.startBar ?? ""}
                onChange={(event) => {
                  const nextStart = parseNullableNumberFromInput(
                    event.target.value,
                  );
                  updateEditingForm({
                    startBar: nextStart,
                    endBar:
                      nextStart !== null &&
                      formBarCount !== null &&
                      (sectionForm.endBar === null ||
                        sectionForm.endBar < nextStart)
                        ? nextStart + formBarCount - 1
                        : sectionForm.endBar,
                  });
                }}
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">
                {t("structure.fields.endBar")}
              </Label>
              <Input
                className="mt-1"
                type="number"
                min={sectionForm.startBar ?? 1}
                step={1}
                value={sectionForm.endBar ?? ""}
                onChange={(event) => {
                  updateEditingForm({
                    endBar: parseNullableNumberFromInput(event.target.value),
                  });
                }}
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">
                {t("structure.fields.bars")}
              </Label>
              <Input
                className="mt-1"
                type="number"
                min={1}
                step={1}
                value={formBarCount ?? ""}
                onChange={(event) => {
                  const nextCount = parseNullableNumberFromInput(
                    event.target.value,
                  );
                  if (nextCount !== null && sectionForm.startBar !== null) {
                    updateEditingForm({
                      endBar: sectionForm.startBar + Math.max(1, nextCount) - 1,
                    });
                  }
                }}
              />
            </div>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground">
              {t("structure.sections.scoreSheet")}
            </Label>
            <Select
              value={sectionForm.scoreSheetId}
              onValueChange={(value) => {
                updateEditingForm({ scoreSheetId: value });
              }}
            >
              <SelectTrigger className="mt-1 w-full">
                <SelectValue
                  placeholder={t("structure.sections.selectScoreSheet")}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={UNASSIGNED_SCORE_SHEET_VALUE}>
                  {t("structure.sections.unassigned")}
                </SelectItem>
                {scoreSheets.map((sheet) => (
                  <SelectItem key={sheet.id} value={sheet.id}>
                    {sheet.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card
      data-selected={isSelected || undefined}
      className={cn(
        "py-2 transition-colors",
        isDragging && "opacity-50",
        isDropTarget && "border-primary",
        isSelected && "border-primary bg-accent/40 ring-1 ring-primary/50",
      )}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <CardContent className="flex items-center justify-between gap-2 px-3">
        <div className="flex items-center gap-2 min-w-0">
          {isDraggable && (
            <button
              type="button"
              draggable
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              className="cursor-grab text-muted-foreground hover:text-foreground"
              aria-label={t("structure.sections.reorderAriaLabel", {
                name: section.name,
              })}
            >
              <GripVerticalIcon className="size-4" />
            </button>
          )}
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{section.name}</div>
            <div className="text-xs text-muted-foreground">
              {t("structure.sections.barSummary", {
                startBar: section.startBar,
                endBar: section.endBar,
                barCount: t("structure.barCount", { count: barCount }),
              })}
              {assignedSheet ? ` · ${assignedSheet.title}` : ""}
            </div>
          </div>
        </div>

        {canEdit && isEditMode && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("structure.sections.actionsAriaLabel")}
              >
                <MoreHorizontalIcon className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={onStartEdit}>
                  <PencilIcon className="size-4" />
                  {t("common:actions.edit")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onDuplicate}>
                  <CopyIcon className="size-4" />
                  {t("structure.sections.duplicate")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={handleRemoveSection}
              >
                <Trash2Icon className="size-4" />
                {t("common:actions.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </CardContent>
    </Card>
  );
}
