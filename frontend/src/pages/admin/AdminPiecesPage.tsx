/*
 * (C) 2026. - Rafael Urben
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ExternalLinkIcon,
  Music2Icon,
  RefreshCcwIcon,
  RotateCcwIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react";
import type {
  PieceMetadataDto,
  RestorablePieceDto,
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

export default function AdminPiecesPage() {
  usePageTitle("Admin - Pieces");

  const adminApi = useAdminApi();
  const [pieces, setPieces] = useState<PieceMetadataDto[]>([]);
  const [restorablePieces, setRestorablePieces] = useState<
    RestorablePieceDto[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadCount, setReloadCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [pieceToRestore, setPieceToRestore] =
    useState<RestorablePieceDto | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      adminApi.adminGetPieces(),
      adminApi.adminGetRestorablePieces(),
    ])
      .then(([allPieces, deletedPieces]) => {
        if (!cancelled) {
          setPieces(allPieces);
          setRestorablePieces(deletedPieces);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to fetch admin pieces:", error);
        if (!cancelled) {
          toast.error("Failed to load pieces.");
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

  const filteredPieces = useMemo(
    () =>
      pieces.filter((piece) =>
        matchesSearch(
          [piece.title, piece.composer, piece.year, piece.difficulty, piece.id],
          searchTerm,
        ),
      ),
    [pieces, searchTerm],
  );

  const filteredRestorablePieces = useMemo(
    () =>
      restorablePieces.filter((piece) =>
        matchesSearch(
          [
            piece.title,
            piece.composer,
            piece.year,
            piece.difficulty,
            piece.id,
            formatUserLabel(piece.deletedBy),
          ],
          searchTerm,
        ),
      ),
    [restorablePieces, searchTerm],
  );

  const handleConfirmRestore = async () => {
    if (!pieceToRestore) {
      return;
    }

    setIsRestoring(true);
    try {
      await adminApi.adminRestorePiece({ id: pieceToRestore.id });
      toast.success(`Restored piece "${pieceToRestore.title}".`);
      setPieceToRestore(null);
      handleRefresh();
    } catch (error: unknown) {
      console.error("Failed to restore piece:", error);
      toast.error("Failed to restore piece.");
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
            placeholder="Search pieces by title, composer, or ID..."
            aria-label="Search pieces"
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
            <Music2Icon className="size-5" />
            <span>All Pieces</span>
            <Badge variant="secondary">{filteredPieces.length}</Badge>
          </CardTitle>
          <CardDescription>
            All currently active pieces across all users, including private
            pieces.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Spinner className="size-6" />
            </div>
          ) : filteredPieces.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No active pieces found.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50 text-left text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Composer</th>
                    <th className="px-4 py-3">Year</th>
                    <th className="px-4 py-3">Visibility</th>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredPieces.map((piece) => (
                    <tr key={piece.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 font-medium">{piece.title}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {piece.composer}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {piece.year}
                      </td>
                      <td className="px-4 py-3">
                        <VisibilityBadge
                          isPublic={piece.isPublic}
                          isDiscoverable={piece.isDiscoverable}
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {piece.id}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" asChild>
                          <Link to={`/pieces/${piece.id}`}>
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
            <span>Restorable (Deleted) Pieces</span>
            <Badge variant="secondary">{filteredRestorablePieces.length}</Badge>
          </CardTitle>
          <CardDescription>
            Deleted pieces that can be restored from audit history with their
            original ID, score sheets, sections, and permissions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Spinner className="size-6" />
            </div>
          ) : filteredRestorablePieces.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No restorable pieces found.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50 text-left text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Composer</th>
                    <th className="px-4 py-3">Deleted At</th>
                    <th className="px-4 py-3">Deleted By</th>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredRestorablePieces.map((piece) => (
                    <tr key={piece.id} className="hover:bg-accent/40">
                      <td className="px-4 py-3 font-medium">{piece.title}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {piece.composer}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {new Date(piece.deletedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {formatUserLabel(piece.deletedBy)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {piece.id}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setPieceToRestore(piece);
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
        open={pieceToRestore !== null}
        onOpenChange={(open) => {
          if (!open && !isRestoring) {
            setPieceToRestore(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restore Piece</DialogTitle>
            <DialogDescription>
              Are you sure you want to restore{" "}
              <span className="font-medium text-foreground">
                {pieceToRestore?.title}
              </span>
              ? Its score sheets, sections, and previous permissions will be
              restored.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setPieceToRestore(null);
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
