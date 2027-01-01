import { Route, Routes } from "react-router-dom";
import Home from "./pages/Home.tsx";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/shadcn/components/ui/sidebar.tsx";
import { Separator } from "@/shadcn/components/ui/separator.tsx";
import { AppSidebar } from "@/components/sidebar/AppSidebar.tsx";
import type { CSSProperties } from "react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { stompService } from "@/service/stompService.ts";
import { useMainStore } from "@/zustand/mainStore.ts";
import {
  usePiecesApi,
  useRoomsApi,
  useUsersApi,
} from "@/api/useAuthenticatedApiClient.ts";
import { useAuth } from "react-oidc-context";
import { toast } from "sonner";
import AppBreadcrumbs from "@/components/navigation/AppBreadcrumbs.tsx";
import type {
  GeneralEventDto,
  UserEventDto,
} from "@/interfaces/async/EventDto.ts";
import ErrorPage from "./pages/error/ErrorPage.tsx";
import { Spinner } from "@/shadcn/components/ui/spinner.tsx";
import { CloudAlertIcon, RefreshCcwIcon } from "lucide-react";
import { useIsAdmin } from "@/service/hooks.ts";
import { useTranslation } from "react-i18next";
import {
  translateBackendError,
  translateBackendErrorTitle,
} from "@/i18n/errorTranslation.ts";
import ShortcutGuideDialog from "@/components/shortcuts/ShortcutGuideDialog.tsx";
import { useKeyboardShortcuts } from "@/service/shortcuts/useKeyboardShortcuts.ts";

const RoomsOverviewPage = lazy(
  () => import("@/pages/overview/RoomsOverviewPage.tsx"),
);
const RoomPageContainer = lazy(
  () => import("@/pages/room/RoomPageContainer.tsx"),
);
const PiecesOverviewPage = lazy(
  () => import("@/pages/overview/PiecesOverviewPage.tsx"),
);
const PiecePageContainer = lazy(
  () => import("@/pages/piece/PiecePageContainer.tsx"),
);
const DebugStompPage = lazy(() => import("@/pages/debug/DebugStompPage.tsx"));
const NoteBuilderPage = lazy(
  () => import("@/pages/playground/builder/NoteBuilderPage.tsx"),
);
const AdminRoutes = lazy(() => import("@/pages/admin/AdminRoutes.tsx"));
const NotFoundPage = lazy(() => import("@/pages/error/NotFoundPage.tsx"));
const ForbiddenPage = lazy(() => import("@/pages/error/ForbiddenPage.tsx"));

const STOMP_CONNECTED_TOAST_ID = "stomp-connected";
const STOMP_DISCONNECTED_TOAST_ID = "stomp-disconnected";

export default function AppAuthenticated() {
  const setConnected = useMainStore((store) => store.setConnected);
  const setCurrentUser = useMainStore((store) => store.setCurrentUser);
  const setPieces = useMainStore((store) => store.setPieces);
  const setRooms = useMainStore((store) => store.setRooms);
  const markPiecesLoaded = useMainStore((store) => store.markPiecesLoaded);
  const markRoomsLoaded = useMainStore((store) => store.markRoomsLoaded);
  const applyGeneralEvent = useMainStore((store) => store.applyGeneralEvent);
  const applyUserPermissionEvent = useMainStore(
    (store) => store.applyUserPermissionEvent,
  );
  const connected = useMainStore((store) => store.connected);
  const toggleShortcutGuide = useMainStore(
    (store) => store.toggleShortcutGuide,
  );

  useKeyboardShortcuts(
    [
      {
        keys: ["?"],
        onTrigger: () => {
          toggleShortcutGuide();
        },
      },
    ],
    { enabled: true },
  );

  const usersApi = useUsersApi();
  const piecesApi = usePiecesApi();
  const roomsApi = useRoomsApi();
  const isAdmin = useIsAdmin();
  const { t } = useTranslation(["common", "auth", "errors"]);
  const auth = useAuth();
  const authRef = useRef(auth);

  useEffect(() => {
    authRef.current = auth;
  }, [auth]);

  const userSubject = auth.user?.profile.sub;
  const [syncedSubject, setSyncedSubject] = useState<string | null>(null);
  const [failedSubject, setFailedSubject] = useState<string | null>(null);
  const [syncAttempt, setSyncAttempt] = useState(0);

  const syncState: "syncing" | "synced" | "error" =
    userSubject && syncedSubject === userSubject
      ? "synced"
      : userSubject && failedSubject === userSubject
        ? "error"
        : "syncing";

  // Synchronize user in backend before firing any other REST or STOMP calls
  useEffect(() => {
    if (!userSubject) {
      return;
    }

    let cancelled = false;

    usersApi
      .syncCurrentUser()
      .then((user) => {
        if (!cancelled) {
          setCurrentUser(user);
          setFailedSubject(null);
          setSyncedSubject(userSubject);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to sync current user:", error);
        if (!cancelled) {
          setSyncedSubject(null);
          setFailedSubject(userSubject);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userSubject, syncAttempt, usersApi, setCurrentUser]);

  // Initialize store from API once user is synced
  useEffect(() => {
    if (syncState !== "synced") {
      return;
    }

    piecesApi
      .getPieces()
      .then((pieces) => {
        setPieces(pieces);
      })
      .catch((err: unknown) => {
        console.error("Failed to fetch pieces:", err);
        markPiecesLoaded();
      });

    roomsApi
      .getRooms()
      .then((rooms) => {
        setRooms(rooms);
      })
      .catch((err: unknown) => {
        console.error("Failed to fetch rooms:", err);
        markRoomsLoaded();
      });
  }, [
    syncState,
    setPieces,
    setRooms,
    markPiecesLoaded,
    markRoomsLoaded,
    piecesApi,
    roomsApi,
    connected,
  ]); // refresh on connected change

  // Global subscriptions
  useEffect(() => {
    if (syncState !== "synced") {
      return;
    }

    const generalHandlerId = stompService.addSubscription(
      "/topic/general",
      (event) => {
        console.log("General event:", event);
        applyGeneralEvent(event as GeneralEventDto, "general");
      },
    );

    const userNotificationHandlerId = stompService.addSubscription(
      "/user/queue/notifications",
      (event) => {
        console.log("User notification:", event);

        const userEvent = event as UserEventDto;

        if (userEvent.type === "error") {
          console.error(
            "Received error event:",
            userEvent.payload.code ?? userEvent.payload.error,
            userEvent.payload.message,
          );
          const title = translateBackendErrorTitle(
            userEvent.payload.code,
            userEvent.payload.error,
          );
          const description = translateBackendError({
            code: userEvent.payload.code,
            message: userEvent.payload.message,
            params: userEvent.payload.params,
          });
          toast.error(title, {
            description,
          });
        } else if (
          userEvent.type === "piece-user-permission-updated" ||
          userEvent.type === "room-user-permission-updated"
        ) {
          applyUserPermissionEvent(userEvent);
        } else {
          applyGeneralEvent(userEvent, "user");
        }
      },
    );

    // Cleanup
    return () => {
      stompService.removeSubscription("/topic/general", generalHandlerId);
      stompService.removeSubscription(
        "/user/queue/notifications",
        userNotificationHandlerId,
      );
    };
  }, [syncState, applyGeneralEvent, applyUserPermissionEvent]);

  // Connect to WebSocket once user is synced (reads latest token dynamically on reconnect)
  useEffect(() => {
    if (syncState !== "synced" || !auth.isAuthenticated) {
      return;
    }

    console.log("Setting up WebSocket connection...");
    stompService.connect(() => authRef.current.user?.access_token, {
      onConnect: () => {
        setConnected(true);
      },
      onDisconnect: () => {
        setConnected(false);
      },
      onWebSocketError: () => {
        setConnected(false);
      },
      onWebSocketClose: () => {
        setConnected(false);
      },
      onStompError: () => {
        setConnected(false);
      },
    });

    // Cleanup function
    return () => {
      console.log("Cleaning up WebSocket connection...");
      void stompService.disconnect();
    };
  }, [syncState, auth.isAuthenticated, setConnected]);

  // Show toast on connection state changes
  useEffect(() => {
    if (connected === false) {
      toast.dismiss(STOMP_CONNECTED_TOAST_ID);
      toast.error(t("common:realtime.disconnected"), {
        id: STOMP_DISCONNECTED_TOAST_ID,
        duration: Infinity,
      });
    } else if (connected) {
      toast.dismiss(STOMP_DISCONNECTED_TOAST_ID);
      toast.info(t("common:realtime.connected"), {
        id: STOMP_CONNECTED_TOAST_ID,
        duration: 2500,
      });
    }
  }, [connected, t]);

  if (syncState === "syncing") {
    return (
      <div className="bg-background flex min-h-svh w-full flex-col items-center justify-center gap-3 p-6">
        <Spinner className="size-6" />
        <p className="text-sm text-muted-foreground">
          {t("auth:initializingSession")}
        </p>
      </div>
    );
  }

  if (syncState === "error") {
    return (
      <ErrorPage
        title={t("errors:syncFailed.title")}
        description={t("errors:syncFailed.description")}
        icon={<CloudAlertIcon />}
        action={() => {
          setFailedSubject(null);
          setSyncAttempt((attempt) => attempt + 1);
        }}
        actionLabel={t("common:actions.retry")}
        actionIcon={<RefreshCcwIcon />}
      />
    );
  }

  return (
    <div className="bg-background flex min-h-svh flex-col items-center justify-center gap-6">
      <SidebarProvider
        className="flex h-auto"
        style={
          {
            "--sidebar-width": "19rem",
          } as CSSProperties
        }
      >
        <AppSidebar />
        <SidebarInset className="min-w-0">
          <header className="flex h-16 shrink-0 items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator
              orientation="vertical"
              className="mr-2 data-[orientation=vertical]:h-4"
            />
            <AppBreadcrumbs />
          </header>
          <main className="min-w-0 flex-1 p-1 md:p-2 lg:p-3">
            <Suspense
              fallback={
                <div className="flex min-h-64 w-full items-center justify-center">
                  <Spinner className="size-6" />
                </div>
              }
            >
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/rooms" element={<RoomsOverviewPage />} />
                <Route path="/rooms/:id" element={<RoomPageContainer />} />
                <Route path="/pieces" element={<PiecesOverviewPage />} />
                <Route path="/pieces/:id" element={<PiecePageContainer />} />
                <Route
                  path="/playground/builder"
                  element={<NoteBuilderPage />}
                />
                <Route path="/debug/stomp" element={<DebugStompPage />} />
                <Route
                  path="/admin/*"
                  element={isAdmin ? <AdminRoutes /> : <ForbiddenPage />}
                />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </main>
        </SidebarInset>
      </SidebarProvider>
      <ShortcutGuideDialog />
    </div>
  );
}
