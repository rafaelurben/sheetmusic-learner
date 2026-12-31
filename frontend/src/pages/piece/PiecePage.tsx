import { Button } from "@/shadcn/components/ui/button";
import { Kbd } from "@/shadcn/components/ui/kbd.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shadcn/components/ui/tooltip.tsx";
import { type PermissionType } from "@/api/generated/openapi";
import { usePiecesApi } from "@/api/useAuthenticatedApiClient.ts";
import { extractRestError } from "@/i18n/errorTranslation.ts";
import EditPieceDialog from "@/components/dialogs/EditPieceDialog.tsx";
import PermissionsPanel from "@/components/permissions/PermissionsPanel.tsx";
import PieceHistory from "@/pages/piece/history/PieceHistory.tsx";
import PieceMetadataCard from "@/pages/piece/PieceMetadataCard.tsx";
import PieceScoreSheetsCard from "@/pages/piece/scoresheets/PieceScoreSheetsCard.tsx";
import PieceStructureInspector from "@/pages/piece/structure/PieceStructureInspector.tsx";
import PieceTimelineStrip from "@/pages/piece/structure/PieceTimelineStrip.tsx";
import type { TimelineSelection } from "@/pages/piece/structure/timelineSelection.ts";
import {
  canEditWithPermission,
  getCurrentUserPermission,
  isOwnerPermission,
  type VisibilityState,
} from "@/service/permissionUtils.ts";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/shadcn/components/ui/sheet";
import { useMainStore } from "@/zustand/mainStore.ts";
import { usePieceStore } from "@/zustand/pieceStore.ts";
import { usePageTitle } from "@/zustand/pageTitleStore.ts";
import { DownloadIcon, HistoryIcon, PlayIcon, UsersIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import PiecePlayerDialog from "@/pages/piece/PiecePlayerDialog.tsx";
import DeleteButton from "@/components/deleteButton.tsx";
import {
  extractFilenameFromContentDisposition,
  triggerBlobDownload,
} from "@/service/pieceTransferUtils.ts";
import { useKeyboardShortcuts } from "@/service/shortcuts/useKeyboardShortcuts.ts";

export default function PiecePage() {
  const { t } = useTranslation("piece");
  const piece = usePieceStore((state) => state.piece);
  const currentUserId = useMainStore((state) => state.currentUser?.id);
  const removePiece = useMainStore((state) => state.removePiece);
  const shortcutGuideOpen = useMainStore((state) => state.shortcutGuideOpen);
  const piecesApi = usePiecesApi();

  const [isPermissionsOpen, setIsPermissionsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const [isEditingPiece, setIsEditingPiece] = useState(false);
  const [isDeletingPiece, setIsDeletingPiece] = useState(false);
  const [isExportingPiece, setIsExportingPiece] = useState(false);
  const [timelineSelection, setTimelineSelection] =
    useState<TimelineSelection | null>(null);

  const currentUserPermission = getCurrentUserPermission(
    piece.permissions,
    currentUserId,
  );
  const isOwner = isOwnerPermission(currentUserPermission?.permissionType);
  const canEditPiece = canEditWithPermission(
    currentUserPermission?.permissionType,
  );

  const sortedScoreSheets = [...piece.scoreSheets].sort(
    (left, right) => left.position - right.position,
  );

  const handleDeletePiece = async () => {
    if (isDeletingPiece) return;

    setIsDeletingPiece(true);
    try {
      await piecesApi.deletePiece({ id: piece.id });
      removePiece(piece.id);
      toast.success(t("toasts.deleted"));
    } catch (error) {
      console.error("Failed to delete piece:", error);
      toast.error(await extractRestError(error, "piece:toasts.deleteFailed"));
    } finally {
      setIsDeletingPiece(false);
    }
  };

  const handleExportPiece = async () => {
    if (!canEditPiece || isExportingPiece) return;

    setIsExportingPiece(true);
    try {
      const response = await piecesApi.exportPieceRaw({ id: piece.id });
      const blob = await response.value();
      const filename = extractFilenameFromContentDisposition(
        response.raw.headers.get("Content-Disposition"),
        piece.title,
      );
      triggerBlobDownload(blob, filename);
    } catch (error) {
      console.error("Failed to export piece:", error);
      toast.error(await extractRestError(error, "piece:toasts.exportFailed"));
    } finally {
      setIsExportingPiece(false);
    }
  };

  const handleVisibilityChange = (visibility: VisibilityState) => {
    if (!isOwner) return;

    try {
      stompPublishingService.pieceUpdate(piece.id, {
        title: piece.title,
        composer: piece.composer,
        year: piece.year,
        description: piece.description,
        difficulty: piece.difficulty,
        bpmRange: piece.bpmRange,
        isPublic: visibility.isPublic,
        isDiscoverable: visibility.isDiscoverable,
      });
    } catch (error) {
      console.error("Failed to publish visibility update request:", error);
      toast.error(t("toasts.visibilityUpdateFailed"));
    }
  };

  const handleAddPermission = (
    userId: string,
    permissionType: PermissionType,
  ) => {
    try {
      stompPublishingService.permissionAdd("piece", piece.id, {
        userId,
        permissionType,
      });
      toast.success(t("toasts.permissionAddSent"));
    } catch (error) {
      console.error("Failed to publish add permission request:", error);
      toast.error(t("toasts.permissionAddFailed"));
    }
  };

  const handleUpdatePermission = (
    userId: string,
    permissionType: PermissionType,
  ) => {
    try {
      stompPublishingService.permissionUpdate("piece", piece.id, {
        userId,
        permissionType,
      });
      toast.success(t("toasts.permissionUpdateSent"));
    } catch (error) {
      console.error("Failed to publish update permission request:", error);
      toast.error(t("toasts.permissionUpdateFailed"));
    }
  };

  const handleRemovePermission = (userId: string) => {
    try {
      stompPublishingService.permissionRemove("piece", piece.id, { userId });
      toast.success(t("toasts.permissionRemoveSent"));
    } catch (error) {
      console.error("Failed to publish remove permission request:", error);
      toast.error(t("toasts.permissionRemoveFailed"));
    }
  };

  usePageTitle(piece.title);

  useKeyboardShortcuts(
    [
      {
        keys: ["p"],
        onTrigger: () => {
          setIsPlayerOpen(true);
        },
      },
    ],
    {
      enabled:
        !isPlayerOpen &&
        !isEditingPiece &&
        !isPermissionsOpen &&
        !isHistoryOpen &&
        !shortcutGuideOpen,
      ignoreWhenDialogOpen: true,
    },
  );

  return (
    <div className="flex w-full min-w-0 lg:h-[calc(100svh-5.5rem)] lg:overflow-hidden">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-2 pt-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-xl font-bold sm:text-2xl">
            {t("page.heading", { title: piece.title })}
          </h1>
          <div className="flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  className="gap-2"
                  onClick={() => {
                    setIsPlayerOpen(true);
                  }}
                  aria-label={t("page.playInDialog")}
                >
                  <PlayIcon className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>{t("page.playInDialog")}</span>
                <Kbd>P</Kbd>
              </TooltipContent>
            </Tooltip>
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => {
                setIsPermissionsOpen(true);
              }}
            >
              <UsersIcon className="size-4" />
              {t("page.permissions")}
            </Button>
            {canEditPiece && (
              <>
                <Button
                  variant="outline"
                  className="gap-2"
                  disabled={isExportingPiece}
                  onClick={() => {
                    void handleExportPiece();
                  }}
                >
                  <DownloadIcon className="size-4" />
                  {isExportingPiece ? t("page.exporting") : t("page.export")}
                </Button>
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={() => {
                    setIsHistoryOpen(true);
                  }}
                >
                  <HistoryIcon className="size-4" />
                  {t("page.history")}
                </Button>
              </>
            )}
            {isOwner && (
              <DeleteButton
                title={t("page.deleteConfirm")}
                disabled={isDeletingPiece}
                variant="destructive"
                action={() => void handleDeletePiece()}
              />
            )}
          </div>
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 lg:flex-row">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
            <PieceMetadataCard
              piece={piece}
              canEdit={canEditPiece}
              openEditDialog={() => {
                setIsEditingPiece(true);
              }}
            />
            <PieceScoreSheetsCard
              scoreSheets={sortedScoreSheets}
              canEdit={canEditPiece}
            />
          </div>

          <div className="flex min-h-0 w-full shrink-0 flex-col gap-4 lg:w-md">
            <PieceStructureInspector
              pieceId={piece.id}
              structure={piece.structure}
              canEdit={canEditPiece}
              selectedElement={timelineSelection}
              onSelectElement={setTimelineSelection}
              onClearSelection={() => {
                setTimelineSelection(null);
              }}
            />
          </div>
        </div>

        <PieceTimelineStrip
          pieceId={piece.id}
          structure={piece.structure}
          canEdit={canEditPiece}
          selectedElement={timelineSelection}
          onSelectElement={setTimelineSelection}
        />
      </div>

      <Sheet open={isPermissionsOpen} onOpenChange={setIsPermissionsOpen}>
        <SheetContent className="w-auto sm:max-w-full md:max-w-lg">
          <SheetHeader>
            <SheetTitle>{t("page.permissions")}</SheetTitle>
          </SheetHeader>
          <PermissionsPanel
            resourceLabel="piece"
            permissions={piece.permissions}
            isPublic={piece.isPublic}
            isDiscoverable={piece.isDiscoverable}
            onVisibilityChange={handleVisibilityChange}
            onAddPermission={handleAddPermission}
            onUpdatePermission={handleUpdatePermission}
            onRemovePermission={handleRemovePermission}
          />
        </SheetContent>
      </Sheet>

      {canEditPiece && (
        <Sheet open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
          <SheetContent className="w-auto sm:max-w-full md:max-w-lg">
            <SheetHeader>
              <SheetTitle>{t("page.history")}</SheetTitle>
            </SheetHeader>
            <PieceHistory pieceId={piece.id} isOpen={isHistoryOpen} />
          </SheetContent>
        </Sheet>
      )}

      {isPlayerOpen && (
        <PiecePlayerDialog
          piece={piece}
          onClosePlayer={() => {
            setIsPlayerOpen(false);
          }}
        />
      )}

      <EditPieceDialog
        open={isEditingPiece}
        onOpenChange={setIsEditingPiece}
        piece={piece}
      />
    </div>
  );
}
