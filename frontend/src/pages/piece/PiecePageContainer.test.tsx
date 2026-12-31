/*
 * (C) 2026. - Rafael Urben
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { PieceDto } from "@/api/generated/openapi";
import PiecePageContainer from "@/pages/piece/PiecePageContainer.tsx";
import { usePieceStore } from "@/zustand/pieceStore.ts";
import { useMainStore } from "@/zustand/mainStore.ts";
import { usePageTitleStore } from "@/zustand/pageTitleStore.ts";
import { stompService } from "@/service/stompService.ts";
import i18n from "@/i18n";

const getPieceMock = vi.fn();
const piecesApiMock = {
  getPiece: getPieceMock,
};

vi.mock("@/api/useAuthenticatedApiClient.ts", () => ({
  usePiecesApi: () => piecesApiMock,
}));

vi.mock("@/pages/piece/PiecePage.tsx", () => ({
  default: () => <div data-testid="piece-page">Piece Loaded</div>,
}));

const samplePiece: PieceDto = {
  id: "piece-123",
  title: "Moonlight Sonata",
  composer: "Beethoven",
  year: "1801",
  difficulty: "Advanced",
  description: "",
  isPublic: true,
  isDiscoverable: true,
  scoreSheets: [],
  permissions: [],
  structure: {
    schemaVersion: 1,
    version: 1,
    totalBars: 16,
    sections: [],
    meterChanges: [],
    tempoEvents: [],
    repeatRules: [],
    pauseRules: [],
  },
};

describe("PiecePageContainer", () => {
  beforeEach(() => {
    getPieceMock.mockReset();
    usePieceStore.getState().reset();
    useMainStore.setState({
      connected: true,
      pieces: {
        [samplePiece.id]: {
          id: samplePiece.id,
          title: samplePiece.title,
          composer: samplePiece.composer,
          year: samplePiece.year,
          difficulty: samplePiece.difficulty,
          description: samplePiece.description,
          isPublic: samplePiece.isPublic,
          isDiscoverable: samplePiece.isDiscoverable,
        },
      },
    });
    usePageTitleStore.setState({ pageTitle: null });
  });

  it("keeps the piece visible and preserves page title when switching language", async () => {
    getPieceMock.mockResolvedValue(samplePiece);
    const addSubSpy = vi
      .spyOn(stompService, "addSubscription")
      .mockReturnValue("sub-1");
    const removeSubSpy = vi
      .spyOn(stompService, "removeSubscription")
      .mockImplementation(() => {
        // noop
      });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={[`/pieces/${samplePiece.id}`]}>
            <Routes>
              <Route path="/pieces/:id" element={<PiecePageContainer />} />
            </Routes>
          </MemoryRouter>,
        );
        await Promise.resolve();
      });

      expect(
        container.querySelector('[data-testid="piece-page"]'),
      ).not.toBeNull();
      expect(usePageTitleStore.getState().pageTitle).toBe(samplePiece.title);

      await act(async () => {
        await i18n.changeLanguage("de");
      });

      expect(
        container.querySelector('[data-testid="piece-page"]'),
      ).not.toBeNull();
      expect(usePieceStore.getState().initialLoadComplete).toBe(true);
      expect(usePageTitleStore.getState().pageTitle).toBe(samplePiece.title);
      expect(addSubSpy).toHaveBeenCalledTimes(1);
      expect(removeSubSpy).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        root.unmount();
        await Promise.resolve();
      });
      container.remove();
    }
  });
});
