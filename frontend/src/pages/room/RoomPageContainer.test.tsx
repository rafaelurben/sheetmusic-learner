/*
 * (C) 2026. - Rafael Urben
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { PieceDto, RoomDto } from "@/api/generated/openapi";
import RoomPageContainer from "@/pages/room/RoomPageContainer.tsx";
import { useRoomStore } from "@/zustand/roomStore.ts";
import { usePieceStore } from "@/zustand/pieceStore.ts";
import { useMainStore } from "@/zustand/mainStore.ts";
import { usePageTitleStore } from "@/zustand/pageTitleStore.ts";
import { stompService } from "@/service/stompService.ts";
import i18n from "@/i18n";

const getRoomMock = vi.fn();
const getPieceMock = vi.fn();
const roomsApiMock = {
  getRoom: getRoomMock,
};
const piecesApiMock = {
  getPiece: getPieceMock,
};

vi.mock("@/api/useAuthenticatedApiClient.ts", () => ({
  useRoomsApi: () => roomsApiMock,
  usePiecesApi: () => piecesApiMock,
}));

vi.mock("@/pages/room/RoomPage", () => ({
  default: () => <div data-testid="room-page">Room Loaded</div>,
}));

const samplePiece: PieceDto = {
  id: "piece-456",
  title: "Fur Elise",
  composer: "Beethoven",
  year: "1810",
  difficulty: "Intermediate",
  description: "",
  isPublic: true,
  isDiscoverable: true,
  scoreSheets: [],
  permissions: [],
  structure: {
    schemaVersion: 1,
    version: 1,
    totalBars: 8,
    sections: [],
    meterChanges: [],
    tempoEvents: [],
    repeatRules: [],
    pauseRules: [],
  },
};

const sampleRoom: RoomDto = {
  id: "room-123",
  title: "Practice Room A",
  isPublic: true,
  isDiscoverable: true,
  pieceId: samplePiece.id,
  playing: false,
  tempoMultiplier: 1,
  countIn: true,
  roomUsers: [],
  permissions: [],
};

describe("RoomPageContainer", () => {
  beforeEach(() => {
    getRoomMock.mockReset();
    getPieceMock.mockReset();
    useRoomStore.getState().reset();
    usePieceStore.getState().reset();
    useMainStore.setState({
      connected: true,
      rooms: {
        [sampleRoom.id]: {
          id: sampleRoom.id,
          title: sampleRoom.title,
          isPublic: sampleRoom.isPublic,
          isDiscoverable: sampleRoom.isDiscoverable,
        },
      },
    });
    usePageTitleStore.setState({ pageTitle: null });
  });

  it("keeps the room and piece loaded and preserves page title when switching language", async () => {
    getRoomMock.mockResolvedValue(sampleRoom);
    getPieceMock.mockResolvedValue(samplePiece);
    vi.spyOn(stompService, "addSubscription").mockReturnValue("sub-1");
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
          <MemoryRouter initialEntries={[`/rooms/${sampleRoom.id}`]}>
            <Routes>
              <Route path="/rooms/:id" element={<RoomPageContainer />} />
            </Routes>
          </MemoryRouter>,
        );
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(
        container.querySelector('[data-testid="room-page"]'),
      ).not.toBeNull();
      expect(usePieceStore.getState().initialLoadComplete).toBe(true);
      expect(usePageTitleStore.getState().pageTitle).toBe(sampleRoom.title);

      await act(async () => {
        await i18n.changeLanguage("de");
      });

      expect(
        container.querySelector('[data-testid="room-page"]'),
      ).not.toBeNull();
      expect(useRoomStore.getState().initialLoadComplete).toBe(true);
      expect(usePieceStore.getState().initialLoadComplete).toBe(true);
      expect(usePageTitleStore.getState().pageTitle).toBe(sampleRoom.title);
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
