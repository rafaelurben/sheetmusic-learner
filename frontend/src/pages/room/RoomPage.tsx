import { type PermissionType } from "@/api/generated/openapi";
import { useRoomStore } from "@/zustand/roomStore.ts";
import {
  SidebarInset,
  SidebarProvider,
} from "@/shadcn/components/ui/sidebar.tsx";
import { SettingsIcon, ShieldIcon, UsersIcon } from "lucide-react";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Card, CardContent } from "@/shadcn/components/ui/card.tsx";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/shadcn/components/ui/sheet.tsx";
import React, { useState } from "react";
import ChatSidebar from "@/pages/room/ChatSidebar.tsx";
import EditRoomDialog from "@/components/dialogs/EditRoomDialog.tsx";
import PermissionsPanel from "@/components/permissions/PermissionsPanel.tsx";
import RoomScoreSheetPanel from "@/pages/room/RoomScoreSheetPanel.tsx";
import {
  canEditWithPermission,
  getCurrentUserPermission,
  isOwnerPermission,
  type VisibilityState,
} from "@/service/permissionUtils.ts";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import { useMainStore } from "@/zustand/mainStore.ts";
import { useRoomsApi } from "@/api/useAuthenticatedApiClient.ts";
import { toast } from "sonner";
import { usePieceStore } from "@/zustand/pieceStore.ts";
import { usePageTitle } from "@/zustand/pageTitleStore.ts";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/shadcn/components/ui/avatar.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shadcn/components/ui/tooltip.tsx";
import ChatToggle from "@/pages/room/ChatToggle.tsx";
import DeleteButton from "@/components/deleteButton.tsx";

export default function RoomPage() {
  const room = useRoomStore((store) => store.room);
  const piece = usePieceStore((state) => state.piece);
  const userId = useMainStore((state) => state.currentUser?.id);
  const removeRoom = useMainStore((state) => state.removeRoom);
  const roomsApi = useRoomsApi();

  const [isEditingRoom, setIsEditingRoom] = useState(false);
  const [isPermissionsOpen, setIsPermissionsOpen] = useState(false);
  const [isDeletingRoom, setIsDeletingRoom] = useState(false);

  const currentUserPermission = getCurrentUserPermission(
    room.permissions,
    userId,
  );
  const isOwner = isOwnerPermission(currentUserPermission?.permissionType);
  const canEditRoom = canEditWithPermission(
    currentUserPermission?.permissionType,
  );

  usePageTitle(room.title);

  const handleDeleteRoom = async () => {
    if (isDeletingRoom) return;

    setIsDeletingRoom(true);
    try {
      await roomsApi.deleteRoom({ id: room.id });
      removeRoom(room.id);
      toast.success("Room deleted.");
    } catch (error) {
      console.error("Failed to delete room:", error);
      toast.error("Failed to delete room.");
    } finally {
      setIsDeletingRoom(false);
    }
  };

  const handleVisibilityChange = (visibility: VisibilityState) => {
    if (!isOwner) return;

    try {
      stompPublishingService.roomUpdate(room.id, {
        title: room.title,
        isPublic: visibility.isPublic,
        isDiscoverable: visibility.isDiscoverable,
      });
    } catch (error) {
      console.error("Failed to publish visibility update request:", error);
      toast.error("Failed to send visibility update request.");
    }
  };

  const handleAddPermission = (
    targetUserId: string,
    permissionType: PermissionType,
  ) => {
    try {
      stompPublishingService.permissionAdd("room", room.id, {
        userId: targetUserId,
        permissionType,
      });
      toast.success("Permission add request sent.");
    } catch (error) {
      console.error("Failed to publish add permission request:", error);
      toast.error("Failed to send add permission request.");
    }
  };

  const handleUpdatePermission = (
    targetUserId: string,
    permissionType: PermissionType,
  ) => {
    try {
      stompPublishingService.permissionUpdate("room", room.id, {
        userId: targetUserId,
        permissionType,
      });
      toast.success("Permission update request sent.");
    } catch (error) {
      console.error("Failed to publish update permission request:", error);
      toast.error("Failed to send permission update request.");
    }
  };

  const handleRemovePermission = (targetUserId: string) => {
    try {
      stompPublishingService.permissionRemove("room", room.id, {
        userId: targetUserId,
      });
      toast.success("Permission remove request sent.");
    } catch (error) {
      console.error("Failed to publish remove permission request:", error);
      toast.error("Failed to send permission remove request.");
    }
  };

  return (
    <SidebarProvider
      className="min-h-0 h-[calc(100vh-4.5rem)] lg:h-[calc(100vh-5.5rem)]"
      defaultOpen={false}
      style={
        {
          "--sidebar-width": "24rem",
          "--sidebar-width-mobile": "20rem",
        } as React.CSSProperties
      }
    >
      <SidebarInset className="min-h-0">
        {/* Main content */}
        <div className="flex flex-col min-h-0 gap-4 p-2 pt-0 ">
          {/* Header */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="text-xl font-bold sm:text-2xl">
              Room: {room.title}
            </h1>
            <div className="flex items-center gap-3">
              {/* Users */}
              <div className="flex items-center gap-2">
                <UsersIcon className="size-5 text-muted-foreground" />
                <div className="flex -space-x-2">
                  {room.roomUsers.map((user) => (
                    <Tooltip key={user.id}>
                      <TooltipTrigger asChild>
                        <Avatar className="size-8 border-2 border-background">
                          <AvatarImage
                            src={user.avatarUrl}
                            alt={`${user.firstName ?? ""} ${user.lastName ?? ""}`.trim()}
                          />
                          <AvatarFallback className="text-xs">
                            {(user.firstName ? user.firstName[0] : "?") +
                              (user.lastName ? user.lastName[0] : "?")}
                          </AvatarFallback>
                        </Avatar>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" align="center">
                        {user.firstName} {user.lastName}
                      </TooltipContent>
                    </Tooltip>
                  ))}
                </div>
              </div>
              {/* Permissions */}
              <Button
                variant="outline"
                className="gap-2"
                onClick={() => {
                  setIsPermissionsOpen(true);
                }}
              >
                <ShieldIcon className="size-4" />
                Permissions
              </Button>
              {/* Chat */}
              <ChatToggle />
              {/* Edit */}
              {canEditRoom && (
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => {
                    setIsEditingRoom(true);
                  }}
                >
                  <SettingsIcon />
                </Button>
              )}
              {isOwner && (
                <DeleteButton
                  variant="destructive"
                  title="Delete this room?"
                  disabled={isDeletingRoom}
                  action={() => void handleDeleteRoom()}
                />
              )}
            </div>
          </div>

          {/* Sheet music and controls */}
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            {piece.id ? (
              <RoomScoreSheetPanel
                room={room}
                canEditRoom={canEditRoom}
                piece={piece}
              />
            ) : (
              <Card className="flex flex-1 flex-col">
                <CardContent className="flex flex-1 items-center justify-center text-center text-muted-foreground">
                  No piece loaded for this room.
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </SidebarInset>

      <ChatSidebar />

      <Sheet open={isPermissionsOpen} onOpenChange={setIsPermissionsOpen}>
        <SheetContent className="w-auto sm:max-w-full md:max-w-lg">
          <SheetHeader>
            <SheetTitle>Permissions</SheetTitle>
          </SheetHeader>
          <PermissionsPanel
            resourceLabel="room"
            permissions={room.permissions}
            isPublic={room.isPublic}
            isDiscoverable={room.isDiscoverable}
            onVisibilityChange={handleVisibilityChange}
            onAddPermission={handleAddPermission}
            onUpdatePermission={handleUpdatePermission}
            onRemovePermission={handleRemovePermission}
          />
        </SheetContent>
      </Sheet>

      <EditRoomDialog
        open={isEditingRoom}
        onOpenChange={setIsEditingRoom}
        room={room}
      />
    </SidebarProvider>
  );
}
