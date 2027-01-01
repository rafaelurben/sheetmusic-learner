import {
  FlaskConicalIcon,
  MoreHorizontal,
  Music2Icon,
  PlusIcon,
  ShieldIcon,
} from "lucide-react";
import { Badge } from "@/shadcn/components/ui/badge.tsx";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/shadcn/components/ui/sidebar.tsx";
import { NavUser } from "@/components/sidebar/NavUser.tsx";
import { useAuth } from "react-oidc-context";
import { Link, NavLink } from "react-router-dom";
import { Button } from "@/shadcn/components/ui/button";
import { CreateRoomDialog } from "@/components/dialogs/CreateRoomDialog.tsx";
import { CreatePieceDialog } from "@/components/dialogs/CreatePieceDialog.tsx";

import { useMainStore } from "@/zustand/mainStore.ts";
import { useIsAdmin } from "@/service/hooks.ts";
import { type ComponentProps, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

const MAX_SIDEBAR_ITEMS = 5;

function sort<T extends { title: string }>(objects: T[], locale: string): T[] {
  return objects.toSorted((a, b) => a.title.localeCompare(b.title, locale));
}

export function AppSidebar({ ...props }: ComponentProps<typeof Sidebar>) {
  const auth = useAuth();
  const isAdmin = useIsAdmin();
  const { t, i18n } = useTranslation("common");
  const piecesRecord = useMainStore((state) => state.pieces);
  const roomsRecord = useMainStore((state) => state.rooms);
  const isConnected = useMainStore((state) => state.connected);

  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isCreatingPiece, setIsCreatingPiece] = useState(false);

  const locale = i18n.resolvedLanguage ?? "en";
  const pieces = useMemo(
    () => sort(Object.values(piecesRecord), locale),
    [piecesRecord, locale],
  );
  const rooms = useMemo(
    () => sort(Object.values(roomsRecord), locale),
    [roomsRecord, locale],
  );

  const visiblePieces = useMemo(
    () => pieces.slice(0, MAX_SIDEBAR_ITEMS),
    [pieces],
  );
  const visibleRooms = useMemo(
    () => rooms.slice(0, MAX_SIDEBAR_ITEMS),
    [rooms],
  );

  const hasMorePieces = pieces.length > MAX_SIDEBAR_ITEMS;
  const hasMoreRooms = rooms.length > MAX_SIDEBAR_ITEMS;

  return (
    <Sidebar variant="sidebar" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link to="/">
                <div className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg">
                  <Music2Icon className="size-4" />
                </div>
                <div className="flex flex-col gap-0.5 leading-none">
                  <span className="font-medium">{t("appName")}</span>
                  <span className="font-light">{t("byAuthor")}</span>
                </div>
                <div
                  className={
                    "flex size-4 items-center justify-center rounded-full text-xs font-semibold text-white ml-auto " +
                    (isConnected ? "bg-green-500" : "bg-red-500")
                  }
                >
                  ●
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="flex items-center justify-between">
            <Link
              to="/pieces"
              className="transition-colors hover:text-sidebar-foreground"
            >
              {t("navigation.pieces")}
            </Link>
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              onClick={() => {
                setIsCreatingPiece(true);
              }}
            >
              <PlusIcon className="size-4" />
            </Button>
          </SidebarGroupLabel>
          <SidebarMenu className="gap-2">
            {visiblePieces.map((piece) => (
              <SidebarMenuItem key={piece.id}>
                <SidebarMenuButton asChild>
                  <NavLink to={`/pieces/${piece.id}`} className="font-medium">
                    {piece.title}
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
            {hasMorePieces ? (
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  className="text-sidebar-foreground/70"
                >
                  <Link to="/pieces">
                    <MoreHorizontal className="size-4" />
                    <span>{t("actions.more")}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ) : null}
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel className="flex items-center justify-between">
            <Link
              to="/rooms"
              className="transition-colors hover:text-sidebar-foreground"
            >
              {t("navigation.rooms")}
            </Link>
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              onClick={() => {
                setIsCreatingRoom(true);
              }}
            >
              <PlusIcon className="size-4" />
            </Button>
          </SidebarGroupLabel>
          <SidebarMenu className="gap-2">
            {visibleRooms.map((room) => (
              <SidebarMenuItem key={room.id}>
                <SidebarMenuButton asChild>
                  <NavLink to={`/rooms/${room.id}`} className="font-medium">
                    {room.title}
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
            {hasMoreRooms ? (
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  className="text-sidebar-foreground/70"
                >
                  <Link to="/rooms">
                    <MoreHorizontal className="size-4" />
                    <span>{t("actions.more")}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ) : null}
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>{t("navigation.playground")}</SidebarGroupLabel>
          <SidebarMenu className="gap-2">
            <SidebarMenuItem>
              <SidebarMenuButton asChild>
                <NavLink
                  to="/playground/builder"
                  className="flex items-center gap-2 font-medium"
                >
                  <FlaskConicalIcon className="size-4" />
                  <span>{t("navigation.noteBuilder")}</span>
                  <Badge
                    variant="secondary"
                    className="ml-auto px-1.5 py-0 text-[10px]"
                  >
                    {t("navigation.beta")}
                  </Badge>
                </NavLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        {isAdmin ? (
          <SidebarGroup>
            <SidebarGroupLabel>
              {t("navigation.administration")}
            </SidebarGroupLabel>
            <SidebarMenu className="gap-2">
              <SidebarMenuItem>
                <SidebarMenuButton asChild>
                  <NavLink to="/admin" className="font-medium">
                    <ShieldIcon className="size-4" />
                    <span>{t("navigation.admin")}</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        ) : null}
      </SidebarContent>
      <SidebarFooter>
        <NavUser
          user={{
            name: auth.user?.profile.name ?? t("navigation.unknownUser"),
            email: auth.user?.profile.email ?? t("navigation.unknownUser"),
            avatar: auth.user?.profile.picture ?? "",
          }}
        />
      </SidebarFooter>

      <CreateRoomDialog
        open={isCreatingRoom}
        onOpenChange={setIsCreatingRoom}
      />
      <CreatePieceDialog
        open={isCreatingPiece}
        onOpenChange={setIsCreatingPiece}
      />
    </Sidebar>
  );
}
