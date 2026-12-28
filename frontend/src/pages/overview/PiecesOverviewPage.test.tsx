/*
 * (C) 2026. - Rafael Urben
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PermissionType, type PieceMetadataDto } from "@/api/generated/openapi";
import PiecesOverviewPage from "@/pages/overview/PiecesOverviewPage.tsx";
import { useMainStore } from "@/zustand/mainStore.ts";

vi.mock("@/components/dialogs/CreatePieceDialog.tsx", () => ({
  CreatePieceDialog: () => null,
}));

vi.mock("@/components/dialogs/ImportPieceDialog.tsx", () => ({
  ImportPieceDialog: () => null,
}));

function makePiece(
  overrides: Partial<PieceMetadataDto> & { id: string; title: string },
): PieceMetadataDto {
  return {
    composer: "Composer",
    year: "2026",
    description: "Description",
    difficulty: "Easy",
    bpmRange: "60-80",
    isPublic: true,
    isDiscoverable: true,
    ...overrides,
  };
}

describe("PiecesOverviewPage", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    useMainStore.setState({
      pieces: {},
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
          <PiecesOverviewPage />
        </MemoryRouter>,
      );
    });
  }

  it("places direct-access discoverable pieces only in Section 1 and public-only in Section 2", () => {
    useMainStore.getState().setPieces([
      makePiece({
        id: "p1",
        title: "My Discoverable Piece",
        isPublic: true,
        isDiscoverable: true,
        userPermissionType: PermissionType.Owner,
      }),
      makePiece({
        id: "p2",
        title: "Shared Editor Piece",
        isPublic: false,
        isDiscoverable: false,
        userPermissionType: PermissionType.Editor,
      }),
      makePiece({
        id: "p3",
        title: "Public Community Piece",
        isPublic: true,
        isDiscoverable: true,
      }),
    ]);

    renderPage();

    const directSection = container.querySelector("#direct-access-pieces");
    const publicSection = container.querySelector(
      "#public-discoverable-pieces",
    );

    expect(directSection?.textContent).toContain("My Discoverable Piece");
    expect(directSection?.textContent).toContain("Owner");
    expect(directSection?.textContent).toContain("Discoverable");
    expect(directSection?.textContent).toContain("Shared Editor Piece");
    expect(directSection?.textContent).not.toContain("Public Community Piece");

    expect(publicSection?.textContent).toContain("Public Community Piece");
    expect(publicSection?.textContent).not.toContain("My Discoverable Piece");
  });

  it("filters Section 1 by role without hiding Section 2", () => {
    useMainStore.getState().setPieces([
      makePiece({
        id: "p1",
        title: "Owned Piece",
        userPermissionType: PermissionType.Owner,
      }),
      makePiece({
        id: "p2",
        title: "Reader Piece",
        userPermissionType: PermissionType.Reader,
      }),
      makePiece({
        id: "p3",
        title: "Public Piece",
      }),
    ]);

    renderPage();

    const readerFilterButton = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        "#direct-access-pieces button",
      ),
    ).find((button) => button.textContent.trim() === "Reader");

    expect(readerFilterButton).toBeDefined();

    act(() => {
      readerFilterButton?.click();
    });

    const directSection = container.querySelector("#direct-access-pieces");
    const publicSection = container.querySelector(
      "#public-discoverable-pieces",
    );

    expect(directSection?.textContent).toContain("Reader Piece");
    expect(directSection?.textContent).not.toContain("Owned Piece");
    expect(publicSection?.textContent).toContain("Public Piece");
  });

  it("filters both sections by search query and shows filtered empty state", () => {
    useMainStore.getState().setPieces([
      makePiece({
        id: "p1",
        title: "Nocturne",
        composer: "Chopin",
        userPermissionType: PermissionType.Owner,
      }),
      makePiece({
        id: "p2",
        title: "Symphony",
        composer: "Mozart",
      }),
    ]);

    renderPage();

    const searchInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search pieces"]',
    );
    expect(searchInput).not.toBeNull();

    act(() => {
      if (searchInput) {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        )?.set?.call(searchInput, "chopin");
        searchInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });

    expect(
      container.querySelector("#direct-access-pieces")?.textContent,
    ).toContain("Nocturne");
    expect(
      container.querySelector("#public-discoverable-pieces")?.textContent,
    ).toContain("No public discoverable pieces match your search.");
  });
});
