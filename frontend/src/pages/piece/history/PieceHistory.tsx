/*
 * (C) 2026. - Rafael Urben
 */
import {
  type PieceDto,
  type PieceHistoryRevisionDto,
} from "@/api/generated/openapi";
import { usePiecesApi } from "@/api/useAuthenticatedApiClient.ts";
import { extractRestError } from "@/i18n/errorTranslation.ts";
import { formatDateTime } from "@/i18n/format.ts";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/components/ui/dialog.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/shadcn/components/ui/collapsible.tsx";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  EyeIcon,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/shadcn/components/ui/badge";
import PiecePlayerDialog from "@/pages/piece/PiecePlayerDialog.tsx";
import { Spinner } from "@/shadcn/components/ui/spinner.tsx";
import { groupRevisionsByDay } from "@/pages/piece/history/pieceHistoryUtils.ts";

interface Props {
  isOpen: boolean;
  pieceId: string;
}

export default function PieceHistory({ isOpen, pieceId }: Readonly<Props>) {
  const { t } = useTranslation(["piece", "common"]);
  const piecesApi = usePiecesApi();

  const [history, setHistory] = useState<PieceHistoryRevisionDto[]>([]);
  const [refreshCount, setRefreshCount] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});
  const [selectedRevision, setSelectedRevision] =
    useState<PieceHistoryRevisionDto | null>(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [isReverting, setIsReverting] = useState(false);
  const [isPreviewPlayerOpen, setIsPreviewPlayerOpen] = useState(false);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewPiece, setPreviewPiece] = useState<PieceDto | null>(null);

  const currentLoadKey = `${pieceId}:${refreshCount}`;
  const isLoading = isOpen && loadedKey !== currentLoadKey;

  const newestRevisionId = useMemo(
    () => (history.length > 0 ? history[0].revisionId : null),
    [history],
  );

  const dayGroups = useMemo(() => groupRevisionsByDay(history), [history]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;

    void piecesApi
      .getPieceHistory({ id: pieceId })
      .then((historyData) => {
        if (!cancelled) {
          setHistory(historyData);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to fetch piece history:", error);
        if (!cancelled) {
          void extractRestError(error, "piece:history.fetchFailed").then(
            (message) => {
              toast.error(message);
            },
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadedKey(currentLoadKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentLoadKey, isOpen, pieceId, piecesApi]);

  const handleRevertClick = (revision: PieceHistoryRevisionDto) => {
    setSelectedRevision(revision);
    setShowConfirmDialog(true);
  };

  const handlePreviewClick = async (revision: PieceHistoryRevisionDto) => {
    if (revision.revisionKind === "DELETE") return;
    setSelectedRevision(revision);
    setIsLoadingPreview(true);
    try {
      const piece = await piecesApi.previewPieceAtRevision({
        id: pieceId,
        revisionId: revision.revisionId,
      });
      setPreviewPiece(piece);
      setIsPreviewPlayerOpen(true);
    } catch (error: unknown) {
      console.error("Failed to preview piece revision:", error);
      toast.error(await extractRestError(error, "piece:history.previewFailed"));
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleConfirmRevert = async () => {
    if (!selectedRevision) return;

    setIsReverting(true);
    try {
      await piecesApi.revertPieceToRevision({
        id: pieceId,
        revisionId: selectedRevision.revisionId,
      });
      toast.success(
        t("history.reverted", { revisionId: selectedRevision.revisionId }),
      );
      setShowConfirmDialog(false);
      setSelectedRevision(null);
    } catch (error: unknown) {
      console.error("Failed to revert piece:", error);
      toast.error(await extractRestError(error, "piece:history.revertFailed"));
    } finally {
      setIsReverting(false);
      setRefreshCount((count) => count + 1);
    }
  };

  if (isLoading) {
    return <div className="text-center py-8">{t("history.loading")}</div>;
  }

  if (history.length === 0) {
    return (
      <div className="text-center py-8 px-24 text-muted-foreground w-full">
        {t("history.empty")}
      </div>
    );
  }

  const getLocalizedDayLabel = (label: string, date: Date): string => {
    if (label === "Today") return t("history.today");
    if (label === "Yesterday") return t("history.yesterday");
    return formatDateTime(date, {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="space-y-3 px-4 overflow-y-scroll">
      <div className="text-sm text-muted-foreground">
        {t("history.summary", {
          revisions: t("history.revisionCount", { count: history.length }),
          days: t("history.dayCount", { count: dayGroups.length }),
        })}
      </div>

      <div className="space-y-3">
        {dayGroups.map((group, index) => {
          const isDayOpen = expandedDays[group.dayKey] ?? index === 0;
          return (
            <Collapsible
              key={group.dayKey}
              open={isDayOpen}
              onOpenChange={(open) => {
                setExpandedDays((current) => ({
                  ...current,
                  [group.dayKey]: open,
                }));
              }}
              className="rounded-lg border"
            >
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm font-medium hover:bg-accent/60 transition-colors rounded-lg"
                >
                  <span className="flex items-center gap-2">
                    {isDayOpen ? (
                      <ChevronDownIcon className="size-4 text-muted-foreground" />
                    ) : (
                      <ChevronRightIcon className="size-4 text-muted-foreground" />
                    )}
                    <span>{getLocalizedDayLabel(group.label, group.date)}</span>
                  </span>
                  <Badge variant="secondary">
                    {t("history.changeCount", {
                      count: group.revisions.length,
                    })}
                  </Badge>
                </button>
              </CollapsibleTrigger>

              <CollapsibleContent className="space-y-2 px-3 pb-3 pt-1">
                {group.revisions.map((revision) => {
                  const revisionDate = new Date(revision.timestamp);
                  const isDeleteRevision = revision.revisionKind === "DELETE";
                  return (
                    <div
                      key={revision.revisionId}
                      className="flex items-center justify-between p-3 border rounded-lg hover:bg-accent transition-colors"
                    >
                      <div className="flex-1">
                        <div className="font-medium">
                          {t("history.revisionTitle", {
                            revisionId: revision.revisionId,
                          })}{" "}
                          {revision.revisionId === newestRevisionId && (
                            <Badge
                              className="ms-1"
                              variant="default"
                              title={t("history.currentTooltip")}
                            >
                              {t("history.current")}
                            </Badge>
                          )}
                          {revision.revisionKind === "REVERT" && (
                            <Badge
                              className="ms-1"
                              variant="destructive"
                              title={t("history.revertTooltip")}
                            >
                              {t("common:actions.revert")}
                            </Badge>
                          )}
                          {revision.revisionKind === "RESTORE" && (
                            <Badge
                              className="ms-1"
                              variant="secondary"
                              title={t("history.restoreTooltip")}
                            >
                              {t("common:actions.restore")}
                            </Badge>
                          )}
                          {isDeleteRevision && (
                            <Badge
                              className="ms-1"
                              variant="destructive"
                              title={t("history.deleteTooltip")}
                            >
                              {t("common:actions.delete")}
                            </Badge>
                          )}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {revision.user.firstName} {revision.user.lastName}
                        </div>
                        <div
                          className="text-xs text-muted-foreground"
                          title={formatDateTime(revisionDate, {
                            dateStyle: "medium",
                            timeStyle: "medium",
                          })}
                        >
                          {formatDateTime(revisionDate, {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </div>
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void handlePreviewClick(revision);
                        }}
                        disabled={isLoadingPreview || isDeleteRevision}
                        className="ml-2"
                      >
                        {isLoadingPreview &&
                        revision.revisionId === selectedRevision?.revisionId ? (
                          <Spinner />
                        ) : (
                          <EyeIcon className="mr-2 h-4 w-4" />
                        )}
                        {t("history.preview")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          handleRevertClick(revision);
                        }}
                        disabled={
                          revision.revisionId === newestRevisionId ||
                          isDeleteRevision
                        }
                        className="ml-2"
                      >
                        <RotateCcw className="mr-2 h-4 w-4" />
                        {t("common:actions.revert")}
                      </Button>
                    </div>
                  );
                })}
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </div>

      <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("history.confirmRevertTitle")}</DialogTitle>
            <DialogDescription>
              {t("history.confirmRevertDescription", {
                revisionId: selectedRevision?.revisionId ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowConfirmDialog(false);
              }}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button
              onClick={() => {
                void handleConfirmRevert();
              }}
              disabled={isReverting}
            >
              {isReverting
                ? t("common:actions.reverting")
                : t("common:actions.revert")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {isPreviewPlayerOpen && previewPiece && (
        <PiecePlayerDialog
          piece={previewPiece}
          onClosePlayer={() => {
            setIsPreviewPlayerOpen(false);
          }}
        />
      )}
    </div>
  );
}
