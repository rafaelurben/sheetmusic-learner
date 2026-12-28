/*
 * (C) 2026. - Rafael Urben
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  DoorOpenIcon,
  ExternalLinkIcon,
  RefreshCcwIcon,
  RotateCcwIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react";
import type {
  RestorableRoomDto,
  RoomMetadataDto,
  UserDto,
} from "@/api/generated/openapi";
import { useAdminApi } from "@/api/useAuthenticatedApiClient.ts";
import { extractRestError } from "@/i18n/errorTranslation.ts";
import { formatDateTime } from "@/i18n/format.ts";
import { VisibilityBadge } from "@/pages/overview/OverviewBadges.tsx";
import { matchesSearch } from "@/pages/overview/overviewUtils.ts";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import { Button } from "@/shadcn/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shadcn/components/ui/card.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/components/ui/dialog.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Spinner } from "@/shadcn/components/ui/spinner.tsx";
import { usePageTitle } from "@/zustand/pageTitleStore.ts";
import { toast } from "sonner";

function formatUserLabel(
  user: UserDto | undefined,
  unknownLabel: string,
): string {
  if (!user) {
    return unknownLabel;
  }
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ");
  if (fullName) {
    return fullName;
  }
  return user.email ?? user.id;
}

export default function AdminRoomsPage() {
  const { t } = useTranslation(["admin", "common"]);
  usePageTitle(t("rooms.pageTitle"));
  const unknownUserLabel = t("common:navigation.unknownUser");

  const adminApi = useAdminApi();
  const [rooms, setRooms] = useState<RoomMetadataDto[]>([]);
  const [restorableRooms, setRestorableRooms] = useState<RestorableRoomDto[]>(
    [],
  );
  const [isLoading, setIsLoading] = useState(true);
  const [reloadCount, setReloadCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [roomToRestore, setRoomToRestore] = useState<RestorableRoomDto | null>(
    null,
  );
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    let cancelled = false;

    Promise.all([adminApi.adminGetRooms(), adminApi.adminGetRestorableRooms()])
      .then(([allRooms, deletedRooms]) => {
        if (!cancelled) {
          setRooms(allRooms);
          setRestorableRooms(deletedRooms);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to fetch admin rooms:", error);
        if (!cancelled) {
          void extractRestError(error, "admin:rooms.toast.loadError").then(
            (message) => {
              if (!cancelled) {
                toast.error(message);
              }
            },
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [adminApi, reloadCount]);

  const handleRefresh = useCallback(() => {
    setIsLoading(true);
    setReloadCount((count) => count + 1);
  }, []);

  const filteredRooms = useMemo(
    () =>
      rooms.filter((room) =>
        matchesSearch([room.title, room.id, room.pieceId ?? ""], searchTerm),
      ),
    [rooms, searchTerm],
  );

  const filteredRestorableRooms = useMemo(
    () =>
      restorableRooms.filter((room) =>
        matchesSearch(
          [
            room.title,
            room.id,
            room.pieceId ?? "",
            formatUserLabel(room.deletedBy, unknownUserLabel),
          ],
          searchTerm,
        ),
      ),
    [restorableRooms, searchTerm, unknownUserLabel],
  );

  const handleConfirmRestore = async () => {
    if (!roomToRestore) {
      return;
    }

    setIsRestoring(true);
    try {
      await adminApi.adminRestoreRoom({ id: roomToRestore.id });
      toast.success(
        t("rooms.toast.restoreSuccess", { title: roomToRestore.title }),
      );
      setRoomToRestore(null);
      handleRefresh();
    } catch (error: unknown) {
      console.error("Failed to restore room:", error);
      const message = await extractRestError(
        error,
        "admin:rooms.toast.restoreError",
      );
      toast.error(message);
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            value={searchTerm}
            onChange={(event) => {
              setSearchTerm(event.target.value);
            }}
            placeholder={t("rooms.searchPlaceholder")}
            aria-label={t("rooms.searchAriaLabel")}
            className="pl-9"
          />
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isLoading}
        >
          <RefreshCcwIcon className="size-4" />
          {t("common:actions.refresh")}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DoorOpenIcon className="size-5" />
            <span>{t("rooms.active.title")}</span>
            <Badge variant="secondary">{filteredRooms.length}</Badge>
          </CardTitle>
          <CardDescription>{t("rooms.active.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Spinner className="size-6" />
            </div>
          ) : filteredRooms.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("rooms.active.empty")}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50 text-left text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">{t("columns.title")}</th>
                    <th className="px-4 py-3">{t("rooms.columns.pieceId")}</th>
                    <th className="px-4 py-3">{t("columns.visibility")}</th>
                    <th className="px-4 py-3">{t("columns.id")}</th>
                    <th className="px-4 py-3 text-right">
                      {t("columns.actions")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredRooms.map((room) => (
                    <tr key={room.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 font-medium">{room.title}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {room.pieceId ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        <VisibilityBadge
                          isPublic={room.isPublic}
                          isDiscoverable={room.isDiscoverable}
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {room.id}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" asChild>
                          <Link to={`/rooms/${room.id}`}>
                            <ExternalLinkIcon className="size-4" />
                            {t("common:actions.open")}
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trash2Icon className="size-5" />
            <span>{t("rooms.restorable.title")}</span>
            <Badge variant="secondary">{filteredRestorableRooms.length}</Badge>
          </CardTitle>
          <CardDescription>{t("rooms.restorable.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Spinner className="size-6" />
            </div>
          ) : filteredRestorableRooms.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("rooms.restorable.empty")}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50 text-left text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">{t("columns.title")}</th>
                    <th className="px-4 py-3">{t("rooms.columns.pieceId")}</th>
                    <th className="px-4 py-3">{t("columns.deletedAt")}</th>
                    <th className="px-4 py-3">{t("columns.deletedBy")}</th>
                    <th className="px-4 py-3">{t("columns.id")}</th>
                    <th className="px-4 py-3 text-right">
                      {t("columns.actions")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredRestorableRooms.map((room) => (
                    <tr key={room.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 font-medium">{room.title}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {room.pieceId ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {formatDateTime(room.deletedAt, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {formatUserLabel(room.deletedBy, unknownUserLabel)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {room.id}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setRoomToRestore(room);
                          }}
                        >
                          <RotateCcwIcon className="size-4" />
                          {t("common:actions.restore")}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={roomToRestore !== null}
        onOpenChange={(open) => {
          if (!open && !isRestoring) {
            setRoomToRestore(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("rooms.restoreDialog.title")}</DialogTitle>
            <DialogDescription>
              <Trans
                i18nKey="rooms.restoreDialog.description"
                ns="admin"
                values={{ title: roomToRestore?.title ?? "" }}
                components={{
                  title: <span className="font-medium text-foreground" />,
                }}
              />
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setRoomToRestore(null);
              }}
              disabled={isRestoring}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button
              onClick={() => {
                void handleConfirmRestore();
              }}
              disabled={isRestoring}
            >
              {isRestoring
                ? t("common:actions.restoring")
                : t("common:actions.restore")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
