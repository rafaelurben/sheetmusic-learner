/*
 * (C) 2026. - Rafael Urben
 */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDaysIcon,
  GaugeIcon,
  GlobeIcon,
  MetronomeIcon,
  Music2Icon,
  PlusIcon,
  SearchIcon,
} from "lucide-react";
import type { PieceMetadataDto } from "@/api/generated/openapi";
import { CreatePieceDialog } from "@/components/dialogs/CreatePieceDialog.tsx";
import {
  RoleBadge,
  VisibilityBadge,
} from "@/pages/overview/OverviewBadges.tsx";
import {
  OverviewSection,
  RoleFilterButtons,
} from "@/pages/overview/OverviewSection.tsx";
import {
  filterByRole,
  matchesSearch,
  partitionByAccess,
  type RoleFilter,
} from "@/pages/overview/overviewUtils.ts";
import { Button } from "@/shadcn/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shadcn/components/ui/card.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Separator } from "@/shadcn/components/ui/separator.tsx";
import { useMainStore } from "@/zustand/mainStore.ts";
import { usePageTitle } from "@/zustand/pageTitleStore.ts";

interface PieceOverviewCardProps {
  piece: PieceMetadataDto;
  showRole: boolean;
}

function PieceOverviewCard({
  piece,
  showRole,
}: Readonly<PieceOverviewCardProps>) {
  return (
    <Link
      to={`/pieces/${piece.id}`}
      className="group block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="flex h-full flex-col transition-colors group-hover:border-primary/50 group-hover:bg-accent/30">
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {showRole && piece.userPermissionType ? (
              <RoleBadge permissionType={piece.userPermissionType} />
            ) : null}
            <VisibilityBadge
              isPublic={piece.isPublic}
              isDiscoverable={piece.isDiscoverable}
            />
          </div>
          <CardTitle className="line-clamp-1">{piece.title}</CardTitle>
          <CardDescription className="line-clamp-1">
            {piece.composer}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col justify-between gap-3">
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {piece.description}
          </p>
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <CalendarDaysIcon className="size-3.5" />
              {piece.year}
            </span>
            <span className="flex items-center gap-1">
              <GaugeIcon className="size-3.5" />
              {piece.difficulty}
            </span>
            {piece.bpmRange ? (
              <span className="flex items-center gap-1">
                <MetronomeIcon className="size-3.5" />
                {piece.bpmRange}
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function PiecesOverviewPage() {
  usePageTitle("Pieces");

  const piecesRecord = useMainStore((state) => state.pieces);
  const piecesLoaded = useMainStore((state) => state.piecesLoaded);

  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [isCreatingPiece, setIsCreatingPiece] = useState(false);

  const { directAccess, publicDiscoverable } = useMemo(
    () => partitionByAccess(Object.values(piecesRecord)),
    [piecesRecord],
  );

  const isSearching = searchTerm.trim().length > 0;

  const filteredDirectAccess = useMemo(
    () =>
      filterByRole(directAccess, roleFilter).filter((piece) =>
        matchesSearch(
          [
            piece.title,
            piece.composer,
            piece.description,
            piece.year,
            piece.difficulty,
            piece.bpmRange,
          ],
          searchTerm,
        ),
      ),
    [directAccess, roleFilter, searchTerm],
  );

  const filteredPublicDiscoverable = useMemo(
    () =>
      publicDiscoverable.filter((piece) =>
        matchesSearch(
          [
            piece.title,
            piece.composer,
            piece.description,
            piece.year,
            piece.difficulty,
            piece.bpmRange,
          ],
          searchTerm,
        ),
      ),
    [publicDiscoverable, searchTerm],
  );

  const createButton = (
    <Button
      onClick={() => {
        setIsCreatingPiece(true);
      }}
    >
      <PlusIcon />
      Create Piece
    </Button>
  );

  return (
    <div className="flex flex-col gap-6 p-2 pt-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">Pieces</h1>
          <p className="text-sm text-muted-foreground">
            Manage pieces shared directly with you or discover public sheet
            music.
          </p>
        </div>
        {createButton}
      </div>

      <div className="relative max-w-md">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="text"
          value={searchTerm}
          onChange={(event) => {
            setSearchTerm(event.target.value);
          }}
          placeholder="Search pieces by title, composer, difficulty..."
          aria-label="Search pieces"
          className="pl-9"
        />
      </div>

      <OverviewSection
        sectionId="direct-access-pieces"
        title="Pieces with direct access"
        description="Pieces where you hold an explicit Owner, Editor, or Reader role."
        count={filteredDirectAccess.length}
        isLoaded={piecesLoaded}
        isEmpty={filteredDirectAccess.length === 0}
        isFiltered={isSearching || roleFilter !== "ALL"}
        emptyIcon={<Music2Icon />}
        emptyTitle="No direct-access pieces"
        emptyDescription="Create your first piece or ask someone to share one with you."
        filteredEmptyDescription="No direct-access pieces match your current search or role filter."
        emptyAction={createButton}
        headerAction={
          directAccess.length > 0 ? (
            <RoleFilterButtons value={roleFilter} onChange={setRoleFilter} />
          ) : null
        }
      >
        {filteredDirectAccess.map((piece) => (
          <PieceOverviewCard key={piece.id} piece={piece} showRole={true} />
        ))}
      </OverviewSection>

      <Separator />

      <OverviewSection
        sectionId="public-discoverable-pieces"
        title="Public discoverable pieces"
        description="Publicly listed pieces you can browse without an explicit role."
        count={filteredPublicDiscoverable.length}
        isLoaded={piecesLoaded}
        isEmpty={filteredPublicDiscoverable.length === 0}
        isFiltered={isSearching}
        emptyIcon={<GlobeIcon />}
        emptyTitle="No public discoverable pieces"
        emptyDescription="There are no other public discoverable pieces right now."
        filteredEmptyDescription="No public discoverable pieces match your search."
      >
        {filteredPublicDiscoverable.map((piece) => (
          <PieceOverviewCard key={piece.id} piece={piece} showRole={false} />
        ))}
      </OverviewSection>

      <CreatePieceDialog
        open={isCreatingPiece}
        onOpenChange={setIsCreatingPiece}
      />
    </div>
  );
}
