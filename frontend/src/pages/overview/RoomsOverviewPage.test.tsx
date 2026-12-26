/*
 * (C) 2026. - Rafael Urben
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PermissionType,
  type PieceMetadataDto,
  type RoomMetadataDto,
} from "@/api/generated/openapi";
import RoomsOverviewPage from "@/pages/overview/RoomsOverviewPage.tsx";
import { useMainStore } from "@/zustand/mainStore.ts";

vi.mock("@/components/dialogs/CreateRoomDialog.tsx", () => ({
  CreateRoomDialog: () => null,
}));

function makeRoom(
  overrides: Partial<RoomMetadataDto> & { id: string; title: string },
): RoomMetadataDto {
  return {
    isPublic: true,
    isDiscoverable: true,
    ...overrides,
  };
}

function makePiece(
  overrides: Partial<PieceMetadataDto> & { id: string; title: string },
): PieceMetadataDto {
  return {
    composer: "Beethoven",
    year: "1801",
    description: "Description",
    difficulty: "Medium",
    bpmRange: "60-120",
    isPublic: true,
    isDiscoverable: true,
    ...overrides,
  };
}

describe("RoomsOverviewPage", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    useMainStore.setState({
      rooms: {},
      pieces: {},
      roomsLoaded: true,
      piecesLoaded: true,
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  function renderPage() {
    act(() => {
      root.render(
        <MemoryRouter>
          <RoomsOverviewPage />
        </MemoryRouter>,
      );
    });
  }

  it("separates direct-access and public discoverable rooms without duplicates and resolves piece states", () => {
    useMainStore.getState().setPieces([
      makePiece({
        id: "piece-1",
        title: "Moonlight Sonata",
        composer: "Beethoven",
      }),
    ]);
    useMainStore.getState().setRooms([
      makeRoom({
        id: "r1",
        title: "My Discoverable Room",
        pieceId: "piece-1",
        userPermissionType: PermissionType.Owner,
      }),
      makeRoom({
        id: "r2",
        title: "Private Piece Room",
        pieceId: "unknown-private-piece",
        isPublic: false,
        isDiscoverable: false,
        userPermissionType: PermissionType.Editor,
      }),
      makeRoom({
        id: "r3",
        title: "Open Community Room",
        pieceId: null,
      }),
    ]);

    renderPage();

    const directSection = container.querySelector("#direct-access-rooms");
    const publicSection = container.querySelector("#public-discoverable-rooms");

    expect(directSection?.textContent).toContain("My Discoverable Room");
    expect(directSection?.textContent).toContain(
      "Moonlight Sonata · Beethoven",
    );
    expect(directSection?.textContent).toContain("Private Piece Room");
    expect(directSection?.textContent).toContain("Piece selected");
    expect(directSection?.textContent).not.toContain("Open Community Room");

    expect(publicSection?.textContent).toContain("Open Community Room");
    expect(publicSection?.textContent).toContain("No piece selected");
    expect(publicSection?.textContent).not.toContain("My Discoverable Room");
  });

  it("filters Section 1 by role and searches across room title and linked piece title", () => {
    useMainStore.getState().setPieces([
      makePiece({
        id: "piece-1",
        title: "Clair de Lune",
        composer: "Debussy",
      }),
    ]);
    useMainStore.getState().setRooms([
      makeRoom({
        id: "r1",
        title: "Owner Session",
        pieceId: "piece-1",
        userPermissionType: PermissionType.Owner,
      }),
      makeRoom({
        id: "r2",
        title: "Reader Session",
        userPermissionType: PermissionType.Reader,
      }),
      makeRoom({
        id: "r3",
        title: "Debussy Jam",
        pieceId: "piece-1",
      }),
    ]);

    renderPage();

    const searchInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search rooms"]',
    );
    act(() => {
      // eslint-disable-next-line @typescript-eslint/unbound-method
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setter?.call(searchInput, "clair");
      searchInput?.dispatchEvent(new Event("input", { bubbles: true }));
    });

    expect(
      container.querySelector("#direct-access-rooms")?.textContent,
    ).toContain("Owner Session");
    expect(
      container.querySelector("#direct-access-rooms")?.textContent,
    ).not.toContain("Reader Session");
    expect(
      container.querySelector("#public-discoverable-rooms")?.textContent,
    ).toContain("Debussy Jam");
  });
});
