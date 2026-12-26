/*
 * (C) 2026. - Rafael Urben
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminUsersPage from "@/pages/admin/AdminUsersPage.tsx";
import AdminPiecesPage from "@/pages/admin/AdminPiecesPage.tsx";
import AdminRoomsPage from "@/pages/admin/AdminRoomsPage.tsx";

const mockAdminApi = {
  adminGetUsers: vi.fn(),
  adminGetPieces: vi.fn(),
  adminGetRestorablePieces: vi.fn(),
  adminRestorePiece: vi.fn(),
  adminGetRooms: vi.fn(),
  adminGetRestorableRooms: vi.fn(),
  adminRestoreRoom: vi.fn(),
};

vi.mock("@/api/useAuthenticatedApiClient.ts", () => ({
  useAdminApi: () => mockAdminApi,
}));

describe("Admin pages", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renders users list on AdminUsersPage", async () => {
    mockAdminApi.adminGetUsers.mockResolvedValue([
      {
        id: "u-1",
        firstName: "Rafael",
        lastName: "Urben",
        email: "rafael@example.test",
      },
    ]);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <AdminUsersPage />
        </MemoryRouter>,
      );
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Rafael Urben");
    expect(container.textContent).toContain("rafael@example.test");
  });

  it("renders active and restorable pieces on AdminPiecesPage and restores a piece", async () => {
    mockAdminApi.adminGetPieces.mockResolvedValue([
      {
        id: "p-active",
        title: "Active Sonata",
        composer: "Mozart",
        year: "1788",
        description: "Desc",
        difficulty: "Medium",
        bpmRange: "100-120",
        isPublic: false,
        isDiscoverable: false,
      },
    ]);
    mockAdminApi.adminGetRestorablePieces.mockResolvedValue([
      {
        id: "p-deleted",
        title: "Deleted Nocturne",
        composer: "Chopin",
        year: "1832",
        difficulty: "Hard",
        isPublic: false,
        isDiscoverable: false,
        deletedAt: "2026-12-26T12:00:00Z",
        deletedBy: {
          id: "u-1",
          firstName: "Rafael",
          lastName: "Urben",
        },
        revisionId: 5,
      },
    ]);
    mockAdminApi.adminRestorePiece.mockResolvedValue({
      id: "p-deleted",
      title: "Deleted Nocturne",
    });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <AdminPiecesPage />
        </MemoryRouter>,
      );
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Active Sonata");
    expect(container.textContent).toContain("Deleted Nocturne");

    const restoreButton = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent.includes("Restore"),
    );
    expect(restoreButton).toBeDefined();

    await act(async () => {
      restoreButton?.click();
      await Promise.resolve();
    });

    const confirmButton = Array.from(
      document.body.querySelectorAll("button"),
    ).find((btn) => btn.textContent === "Restore" && btn !== restoreButton);
    expect(confirmButton).toBeDefined();

    await act(async () => {
      confirmButton?.click();
      await Promise.resolve();
    });

    expect(mockAdminApi.adminRestorePiece).toHaveBeenCalledWith({
      id: "p-deleted",
    });
  });

  it("renders active and restorable rooms on AdminRoomsPage and restores a room", async () => {
    mockAdminApi.adminGetRooms.mockResolvedValue([
      {
        id: "r-active",
        title: "Active Practice Room",
        pieceId: null,
        isPublic: true,
        isDiscoverable: false,
      },
    ]);
    mockAdminApi.adminGetRestorableRooms.mockResolvedValue([
      {
        id: "r-deleted",
        title: "Deleted Rehearsal Room",
        pieceId: "p-1",
        isPublic: false,
        isDiscoverable: false,
        deletedAt: "2026-12-26T12:00:00Z",
        deletedBy: {
          id: "u-1",
          firstName: "Rafael",
          lastName: "Urben",
        },
        revisionId: 7,
      },
    ]);
    mockAdminApi.adminRestoreRoom.mockResolvedValue({
      id: "r-deleted",
      title: "Deleted Rehearsal Room",
    });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <AdminRoomsPage />
        </MemoryRouter>,
      );
      await Promise.resolve();
    });

    expect(container.textContent).toContain("Active Practice Room");
    expect(container.textContent).toContain("Deleted Rehearsal Room");

    const restoreButton = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent.includes("Restore"),
    );
    expect(restoreButton).toBeDefined();

    await act(async () => {
      restoreButton?.click();
      await Promise.resolve();
    });

    const confirmButton = Array.from(
      document.body.querySelectorAll("button"),
    ).find((btn) => btn.textContent === "Restore" && btn !== restoreButton);
    expect(confirmButton).toBeDefined();

    await act(async () => {
      confirmButton?.click();
      await Promise.resolve();
    });

    expect(mockAdminApi.adminRestoreRoom).toHaveBeenCalledWith({
      id: "r-deleted",
    });
  });
});
