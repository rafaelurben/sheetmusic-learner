/*
 * (C) 2026. - Rafael Urben
 */
import { useNavigate, useParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { usePiecesApi } from "@/api/useAuthenticatedApiClient.ts";
import { ResponseError } from "@/api/generated/openapi";
import { extractRestError } from "@/i18n/errorTranslation.ts";
import { Spinner } from "@/shadcn/components/ui/spinner.tsx";
import { stompService } from "@/service/stompService.ts";
import type { PieceEventDto } from "@/interfaces/async/EventDto.ts";
import { toast } from "sonner";
import PiecePage from "@/pages/piece/PiecePage.tsx";
import { usePieceStore } from "@/zustand/pieceStore.ts";
import { useMainStore } from "@/zustand/mainStore.ts";
import { usePageTitle } from "@/zustand/pageTitleStore.ts";
import ErrorPage from "@/pages/error/ErrorPage.tsx";
import ForbiddenPage from "@/pages/error/ForbiddenPage.tsx";

export default function PiecePageContainer() {
  const { t } = useTranslation("piece");
  const { id } = useParams();
  const [notFound, setNotFound] = useState(false);
  const [notAllowed, setNotAllowed] = useState(false);
  const connected = useMainStore((state) => state.connected);
  const pieceFromMainStore = useMainStore((state) =>
    id ? state.pieces[id] : undefined,
  );
  const piecesApi = usePiecesApi();
  const navigate = useNavigate();

  const { setPiece, reset, initialLoadComplete, applyPieceEvent } =
    usePieceStore();
  const tRef = useRef(t);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    return () => {
      reset();
    };
  }, [id, reset]);

  usePageTitle(pieceFromMainStore?.title ?? t("page.unknownPiece"));

  useEffect(() => {
    if (id) {
      piecesApi
        .getPiece({ id })
        .then((piece) => {
          setPiece(piece);
          setNotFound(false);
          setNotAllowed(false);
        })
        .catch((err: unknown) => {
          console.error(`Failed to fetch piece ${id}:`, err);
          if (err instanceof ResponseError) {
            if (err.response.status === 404) {
              setNotFound(true);
              return;
            }
            if (err.response.status === 403) {
              setNotAllowed(true);
              return;
            }
          }
          void extractRestError(err, "piece:toasts.loadFailed").then(
            (message) => {
              toast.error(message);
            },
          );
        });
    }
  }, [id, piecesApi, setPiece, connected]); // refresh on connected change

  useEffect(() => {
    if (!id || !initialLoadComplete || notFound) return;

    const subId = stompService.addSubscription(`/topic/piece.${id}`, (evt) => {
      const event = evt as PieceEventDto;
      console.log(`Event for piece ${id}:`, event);

      applyPieceEvent(event);

      if (event.type === "piece-deleted") {
        void navigate("/");
        toast.info(tRef.current("toasts.deletedWhileViewing"));
      }
    });

    return () => {
      stompService.removeSubscription(`/topic/piece.${id}`, subId);
    };
  }, [id, initialLoadComplete, notFound, applyPieceEvent, navigate]);

  if (notFound) {
    return (
      <ErrorPage
        title={t("page.notFoundTitle")}
        description={t("page.notFoundDescription")}
        action={() => {
          void navigate("/");
        }}
      />
    );
  } else if (notAllowed) {
    return <ForbiddenPage />;
  } else if (initialLoadComplete) {
    return <PiecePage />;
  } else {
    return <Spinner />;
  }
}
