/*
 * (C) 2026. - Rafael Urben
 */
import { useCallback, useEffect, useMemo, useState } from "react";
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

function formatUserLabel(user?: UserDto): string {
  if (!user) {
    return "Unknown";
  }
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ");
  if (fullName) {
    return fullName;
  }
  return user.email ?? user.id;
}

export default function AdminRoomsPage() {
  usePageTitle("Admin - Rooms");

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
          toast.error("Failed to load rooms.");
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
            formatUserLabel(room.deletedBy),
          ],
          searchTerm,
        ),
      ),
    [restorableRooms, searchTerm],
  );

  const handleConfirmRestore = async () => {
    if (!roomToRestore) {
      return;
    }

    setIsRestoring(true);
    try {
      await adminApi.adminRestoreRoom({ id: roomToRestore.id });
      toast.success(`Restored room "${roomToRestore.title}".`);
      setRoomToRestore(null);
      handleRefresh();
    } catch (error: unknown) {
      console.error("Failed to restore room:", error);
      toast.error("Failed to restore room.");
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
            placeholder="Search rooms by title or ID..."
            aria-label="Search rooms"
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
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DoorOpenIcon className="size-5" />
            <span>All Rooms</span>
            <Badge variant="secondary">{filteredRooms.length}</Badge>
          </CardTitle>
          <CardDescription>
            All currently active rooms across all users, including private
            rooms.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Spinner className="size-6" />
            </div>
          ) : filteredRooms.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No active rooms found.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50 text-left text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Piece ID</th>
                    <th className="px-4 py-3">Visibility</th>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3 text-right">Actions</th>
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
                            Open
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
            <span>Restorable (Deleted) Rooms</span>
            <Badge variant="secondary">{filteredRestorableRooms.length}</Badge>
          </CardTitle>
          <CardDescription>
            Deleted rooms that can be restored from audit history with their
            original ID and permissions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Spinner className="size-6" />
            </div>
          ) : filteredRestorableRooms.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No restorable rooms found.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50 text-left text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Piece ID</th>
                    <th className="px-4 py-3">Deleted At</th>
                    <th className="px-4 py-3">Deleted By</th>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3 text-right">Actions</th>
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
                        {new Date(room.deletedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {formatUserLabel(room.deletedBy)}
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
                          Restore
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
            <DialogTitle>Restore Room</DialogTitle>
            <DialogDescription>
              Are you sure you want to restore{" "}
              <span className="font-medium text-foreground">
                {roomToRestore?.title}
              </span>
              ? Its configuration and previous permissions will be restored. If
              the previously selected piece was deleted, the room will open
              without a selected piece.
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
              Cancel
            </Button>
            <Button
              onClick={() => {
                void handleConfirmRestore();
              }}
              disabled={isRestoring}
            >
              {isRestoring ? "Restoring..." : "Restore"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
