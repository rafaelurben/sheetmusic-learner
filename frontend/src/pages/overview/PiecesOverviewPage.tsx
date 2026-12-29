/*
 * (C) 2026. - Rafael Urben
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  CalendarDaysIcon,
  GaugeIcon,
  GlobeIcon,
  MetronomeIcon,
  Music2Icon,
  PlusIcon,
  SearchIcon,
  UploadIcon,
} from "lucide-react";
import type { PieceMetadataDto } from "@/api/generated/openapi";
import { CreatePieceDialog } from "@/components/dialogs/CreatePieceDialog.tsx";
import { ImportPieceDialog } from "@/components/dialogs/ImportPieceDialog.tsx";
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
  const { t } = useTranslation(["home", "common"]);
  usePageTitle(t("common:navigation.pieces"));

  const piecesRecord = useMainStore((state) => state.pieces);
  const piecesLoaded = useMainStore((state) => state.piecesLoaded);

  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [isCreatingPiece, setIsCreatingPiece] = useState(false);
  const [isImportingPiece, setIsImportingPiece] = useState(false);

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

  const actionButtons = (
    <div className="flex items-center gap-2">
      <Button
        variant="outline"
        onClick={() => {
          setIsImportingPiece(true);
        }}
      >
        <UploadIcon />
        {t("home:piecesOverview.importButton")}
      </Button>
      <Button
        onClick={() => {
          setIsCreatingPiece(true);
        }}
      >
        <PlusIcon />
        {t("home:piecesOverview.createButton")}
      </Button>
    </div>
  );

  return (
    <div className="flex flex-col gap-6 p-2 pt-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">
            {t("common:navigation.pieces")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("home:piecesOverview.subtitle")}
          </p>
        </div>
        {actionButtons}
      </div>

      <div className="relative max-w-md">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="text"
          value={searchTerm}
          onChange={(event) => {
            setSearchTerm(event.target.value);
          }}
          placeholder={t("home:piecesOverview.searchPlaceholder")}
          aria-label={t("home:piecesList.searchPlaceholder")}
          className="pl-9"
        />
      </div>

      <OverviewSection
        sectionId="direct-access-pieces"
        title={t("home:piecesOverview.directAccess.title")}
        description={t("home:piecesOverview.directAccess.description")}
        count={filteredDirectAccess.length}
        isLoaded={piecesLoaded}
        isEmpty={filteredDirectAccess.length === 0}
        isFiltered={isSearching || roleFilter !== "ALL"}
        emptyIcon={<Music2Icon />}
        emptyTitle={t("home:piecesOverview.directAccess.emptyTitle")}
        emptyDescription={t(
          "home:piecesOverview.directAccess.emptyDescription",
        )}
        filteredEmptyDescription={t(
          "home:piecesOverview.directAccess.filteredEmptyDescription",
        )}
        emptyAction={actionButtons}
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
        title={t("home:piecesOverview.publicDiscoverable.title")}
        description={t("home:piecesOverview.publicDiscoverable.description")}
        count={filteredPublicDiscoverable.length}
        isLoaded={piecesLoaded}
        isEmpty={filteredPublicDiscoverable.length === 0}
        isFiltered={isSearching}
        emptyIcon={<GlobeIcon />}
        emptyTitle={t("home:piecesOverview.publicDiscoverable.emptyTitle")}
        emptyDescription={t(
          "home:piecesOverview.publicDiscoverable.emptyDescription",
        )}
        filteredEmptyDescription={t(
          "home:piecesOverview.publicDiscoverable.filteredEmptyDescription",
        )}
      >
        {filteredPublicDiscoverable.map((piece) => (
          <PieceOverviewCard key={piece.id} piece={piece} showRole={false} />
        ))}
      </OverviewSection>

      <CreatePieceDialog
        open={isCreatingPiece}
        onOpenChange={setIsCreatingPiece}
      />
      <ImportPieceDialog
        open={isImportingPiece}
        onOpenChange={setIsImportingPiece}
      />
    </div>
  );
}
