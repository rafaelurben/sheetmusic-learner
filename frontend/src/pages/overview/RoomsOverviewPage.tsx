/*
 * (C) 2026. - Rafael Urben
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  DoorOpenIcon,
  GlobeIcon,
  Music2Icon,
  PlusIcon,
  SearchIcon,
} from "lucide-react";
import type {
  PieceMetadataDto,
  RoomMetadataDto,
} from "@/api/generated/openapi";
import { CreateRoomDialog } from "@/components/dialogs/CreateRoomDialog.tsx";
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
  CardHeader,
  CardTitle,
} from "@/shadcn/components/ui/card.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Separator } from "@/shadcn/components/ui/separator.tsx";
import { useMainStore } from "@/zustand/mainStore.ts";
import { usePageTitle } from "@/zustand/pageTitleStore.ts";

interface RoomOverviewCardProps {
  room: RoomMetadataDto;
  piece: PieceMetadataDto | undefined;
  showRole: boolean;
}

function RoomOverviewCard({
  room,
  piece,
  showRole,
}: Readonly<RoomOverviewCardProps>) {
  const { t } = useTranslation("home");

  return (
    <Link
      to={`/rooms/${room.id}`}
      className="group block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="flex h-full flex-col transition-colors group-hover:border-primary/50 group-hover:bg-accent/30">
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {showRole && room.userPermissionType ? (
              <RoleBadge permissionType={room.userPermissionType} />
            ) : null}
            <VisibilityBadge
              isPublic={room.isPublic}
              isDiscoverable={room.isDiscoverable}
            />
          </div>
          <CardTitle className="line-clamp-1">{room.title}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-1 items-end">
          <div className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
            <Music2Icon className="size-4 shrink-0" />
            {piece ? (
              <span className="truncate">
                {piece.title}
                {piece.composer ? ` · ${piece.composer}` : ""}
              </span>
            ) : room.pieceId ? (
              <span>{t("roomsOverview.pieceSelected")}</span>
            ) : (
              <span className="italic">
                {t("roomsOverview.noPieceSelected")}
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function RoomsOverviewPage() {
  const { t } = useTranslation(["home", "common"]);
  usePageTitle(t("common:navigation.rooms"));

  const roomsRecord = useMainStore((state) => state.rooms);
  const roomsLoaded = useMainStore((state) => state.roomsLoaded);
  const piecesRecord = useMainStore((state) => state.pieces);

  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);

  const { directAccess, publicDiscoverable } = useMemo(
    () => partitionByAccess(Object.values(roomsRecord)),
    [roomsRecord],
  );

  const isSearching = searchTerm.trim().length > 0;

  const filteredDirectAccess = useMemo(
    () =>
      filterByRole(directAccess, roleFilter).filter((room) => {
        const piece = room.pieceId ? piecesRecord[room.pieceId] : undefined;
        return matchesSearch(
          [room.title, piece?.title, piece?.composer],
          searchTerm,
        );
      }),
    [directAccess, piecesRecord, roleFilter, searchTerm],
  );

  const filteredPublicDiscoverable = useMemo(
    () =>
      publicDiscoverable.filter((room) => {
        const piece = room.pieceId ? piecesRecord[room.pieceId] : undefined;
        return matchesSearch(
          [room.title, piece?.title, piece?.composer],
          searchTerm,
        );
      }),
    [piecesRecord, publicDiscoverable, searchTerm],
  );

  const createButton = (
    <Button
      onClick={() => {
        setIsCreatingRoom(true);
      }}
    >
      <PlusIcon />
      {t("home:roomsOverview.createButton")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6 p-2 pt-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">
            {t("common:navigation.rooms")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("home:roomsOverview.subtitle")}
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
          placeholder={t("home:roomsOverview.searchPlaceholder")}
          aria-label={t("home:roomsList.searchPlaceholder")}
          className="pl-9"
        />
      </div>

      <OverviewSection
        sectionId="direct-access-rooms"
        title={t("home:roomsOverview.directAccess.title")}
        description={t("home:roomsOverview.directAccess.description")}
        count={filteredDirectAccess.length}
        isLoaded={roomsLoaded}
        isEmpty={filteredDirectAccess.length === 0}
        isFiltered={isSearching || roleFilter !== "ALL"}
        emptyIcon={<DoorOpenIcon />}
        emptyTitle={t("home:roomsOverview.directAccess.emptyTitle")}
        emptyDescription={t("home:roomsOverview.directAccess.emptyDescription")}
        filteredEmptyDescription={t(
          "home:roomsOverview.directAccess.filteredEmptyDescription",
        )}
        emptyAction={createButton}
        headerAction={
          directAccess.length > 0 ? (
            <RoleFilterButtons value={roleFilter} onChange={setRoleFilter} />
          ) : null
        }
      >
        {filteredDirectAccess.map((room) => (
          <RoomOverviewCard
            key={room.id}
            room={room}
            piece={room.pieceId ? piecesRecord[room.pieceId] : undefined}
            showRole={true}
          />
        ))}
      </OverviewSection>

      <Separator />

      <OverviewSection
        sectionId="public-discoverable-rooms"
        title={t("home:roomsOverview.publicDiscoverable.title")}
        description={t("home:roomsOverview.publicDiscoverable.description")}
        count={filteredPublicDiscoverable.length}
        isLoaded={roomsLoaded}
        isEmpty={filteredPublicDiscoverable.length === 0}
        isFiltered={isSearching}
        emptyIcon={<GlobeIcon />}
        emptyTitle={t("home:roomsOverview.publicDiscoverable.emptyTitle")}
        emptyDescription={t(
          "home:roomsOverview.publicDiscoverable.emptyDescription",
        )}
        filteredEmptyDescription={t(
          "home:roomsOverview.publicDiscoverable.filteredEmptyDescription",
        )}
      >
        {filteredPublicDiscoverable.map((room) => (
          <RoomOverviewCard
            key={room.id}
            room={room}
            piece={room.pieceId ? piecesRecord[room.pieceId] : undefined}
            showRole={false}
          />
        ))}
      </OverviewSection>

      <CreateRoomDialog
        open={isCreatingRoom}
        onOpenChange={setIsCreatingRoom}
      />
    </div>
  );
}
