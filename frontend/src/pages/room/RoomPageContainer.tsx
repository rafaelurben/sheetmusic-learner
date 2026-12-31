import { useNavigate, useParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { stompService } from "@/service/stompService.ts";
import { useRoomStore } from "@/zustand/roomStore.ts";
import { usePieceStore } from "@/zustand/pieceStore.ts";
import { usePiecesApi, useRoomsApi } from "@/api/useAuthenticatedApiClient.ts";
import RoomPage from "./RoomPage";
import { Spinner } from "@/shadcn/components/ui/spinner.tsx";
import { ResponseError } from "@/api/generated/openapi";
import type {
  PieceEventDto,
  RoomEventDto,
} from "@/interfaces/async/EventDto.ts";
import { toast } from "sonner";

import { usePageTitle } from "@/zustand/pageTitleStore.ts";
import { useMainStore } from "@/zustand/mainStore.ts";
import type { SubscribeDestinationName } from "@/interfaces/async/helpers/SubscribeDestinationName.ts";
import ErrorPage from "@/pages/error/ErrorPage.tsx";
import ForbiddenPage from "@/pages/error/ForbiddenPage.tsx";
import { useTranslation } from "react-i18next";
import { extractRestError } from "@/i18n/errorTranslation.ts";

export default function RoomPageContainer() {
  const { t } = useTranslation("room");
  const { id } = useParams();
  const [notFound, setNotFound] = useState(false);
  const [notAllowed, setNotAllowed] = useState(false);
  const connected = useMainStore((state) => state.connected);
  const roomFromMainStore = useMainStore((state) =>
    id ? state.rooms[id] : undefined,
  );
  const currentUserId = useMainStore((state) => state.currentUser?.id);
  const {
    room,
    setRoom,
    reset: resetRoomStore,
    initialLoadComplete,
    applyRoomEvent,
  } = useRoomStore();
  const { setPiece, reset: resetPieceStore, applyPieceEvent } = usePieceStore();
  const roomsApi = useRoomsApi();
  const piecesApi = usePiecesApi();
  const navigate = useNavigate();
  const tRef = useRef(t);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    return () => {
      resetRoomStore();
      resetPieceStore();
    };
  }, [id, resetRoomStore, resetPieceStore]);

  useEffect(() => {
    return () => {
      resetPieceStore();
    };
  }, [room.pieceId, resetPieceStore]);

  usePageTitle(roomFromMainStore?.title ?? t("unknownRoom"));

  // Async room store sub
  useEffect(() => {
    if (id && initialLoadComplete && !notFound) {
      const subId = stompService.addSubscription(`/topic/room.${id}`, (evt) => {
        const event = evt as RoomEventDto;
        console.log(`Event for room ${id}:`, event);

        const handlingResult = applyRoomEvent(event);
        if (!handlingResult) {
          return;
        }

        switch (handlingResult.type) {
          case "chat-message":
            if (handlingResult.senderId !== currentUserId) {
              toast.message(tRef.current("events.newChatMessage"), {
                duration: 1500,
              });
            }
            break;
          case "user-joined":
            toast.info(
              tRef.current("events.userJoined", {
                name:
                  handlingResult.userFullName ||
                  tRef.current("events.anonymousUser"),
              }),
            );
            break;
          case "user-left":
            toast.info(
              tRef.current("events.userLeft", {
                name:
                  handlingResult.userFullName ||
                  tRef.current("events.anonymousUser"),
              }),
            );
            break;
          case "room-deleted":
            void navigate("/");
            toast.info(tRef.current("events.roomDeleted"));
            break;
          default:
            console.warn(`Unhandled event type ${event.type} for room ${id}`);
            break;
        }
      });

      return () => {
        stompService.removeSubscription(`/topic/room.${id}`, subId);
      };
    }
  }, [
    id,
    initialLoadComplete,
    notFound,
    currentUserId,
    navigate,
    applyRoomEvent,
  ]);

  // Sync room API
  useEffect(() => {
    if (id) {
      roomsApi
        .getRoom({ id })
        .then((room) => {
          setRoom(room);
          setNotFound(false);
          setNotAllowed(false);
        })
        .catch((err: unknown) => {
          console.error(`Failed to fetch room ${id}:`, err);
          if (err instanceof ResponseError) {
            if (err.response.status === 404) {
              setNotFound(true);
              return;
            } else if (err.response.status === 403) {
              setNotAllowed(true);
              return;
            }
          }
          void extractRestError(err, "room:errors.loadFailed").then(
            (message) => {
              toast.error(message);
            },
          );
        });
    }
  }, [id, setRoom, roomsApi, connected]); // refresh on connected change

  // Sync Piece API
  useEffect(() => {
    if (!initialLoadComplete || notFound) {
      return;
    }

    if (!room.pieceId) {
      resetPieceStore();
      return;
    }

    const pieceId = room.pieceId;

    piecesApi
      .getPiece({ id: pieceId })
      .then((piece) => {
        setPiece(piece);
      })
      .catch((err: unknown) => {
        console.error(`Failed to fetch piece ${pieceId}:`, err);
        resetPieceStore();
        void extractRestError(err, "room:errors.loadPieceFailed").then(
          (message) => {
            toast.error(message);
          },
        );
      });
  }, [
    initialLoadComplete,
    notFound,
    room.pieceId,
    piecesApi,
    setPiece,
    resetPieceStore,
    connected, // refresh on connected change
  ]);

  // Async piece store sub
  useEffect(() => {
    if (!initialLoadComplete || notFound || !room.pieceId) {
      return;
    }

    const pieceId = room.pieceId;
    const pieceTopic =
      `/topic/piece.${pieceId}` satisfies SubscribeDestinationName;
    const subId = stompService.addSubscription(pieceTopic, (evt) => {
      const event = evt as PieceEventDto;
      console.log(`Event for piece ${pieceId}:`, event);

      applyPieceEvent(event);

      if (event.type === "piece-deleted") {
        toast.info(tRef.current("events.pieceDeleted"));
      }
    });

    return () => {
      stompService.removeSubscription(pieceTopic, subId);
    };
  }, [initialLoadComplete, notFound, room.pieceId, applyPieceEvent]);

  if (notFound) {
    return (
      <ErrorPage
        title={t("notFound.title")}
        description={t("notFound.description")}
        action={() => {
          void navigate("/");
        }}
      />
    );
  } else if (notAllowed) {
    return <ForbiddenPage />;
  } else if (initialLoadComplete) {
    return <RoomPage />;
  } else {
    return <Spinner />;
  }
}
