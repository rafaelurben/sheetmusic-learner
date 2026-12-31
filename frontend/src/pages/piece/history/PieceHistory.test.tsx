/*
 * (C) 2026. - Rafael Urben
 */
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { PieceHistoryRevisionDto } from "@/api/generated/openapi";
import PieceHistory from "@/pages/piece/history/PieceHistory.tsx";
import { groupRevisionsByDay } from "@/pages/piece/history/pieceHistoryUtils.ts";

const getPieceHistoryMock = vi.fn();
const piecesApiMock = {
  getPieceHistory: getPieceHistoryMock,
  previewPieceAtRevision: vi.fn(),
  revertPieceToRevision: vi.fn(),
};

vi.mock("@/api/useAuthenticatedApiClient.ts", () => ({
  usePiecesApi: () => piecesApiMock,
}));

vi.mock("@/pages/piece/PiecePlayerDialog.tsx", () => ({
  default: () => null,
}));

function createRevision(
  revisionId: number,
  timestamp: string,
  revisionKind: PieceHistoryRevisionDto["revisionKind"] = "DEFAULT",
): PieceHistoryRevisionDto {
  return {
    revisionId,
    timestamp,
    revisionKind,
    user: {
      id: "user-1",
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
    },
  };
}

describe("groupRevisionsByDay", () => {
  it("groups revisions by local day and labels Today and Yesterday", () => {
    const now = new Date(2026, 4, 10, 15, 0, 0);
    const todayLate = new Date(2026, 4, 10, 14, 30, 0).toISOString();
    const todayEarly = new Date(2026, 4, 10, 9, 15, 0).toISOString();
    const yesterday = new Date(2026, 4, 9, 18, 0, 0).toISOString();
    const older = new Date(2026, 4, 2, 12, 0, 0).toISOString();

    const groups = groupRevisionsByDay(
      [
        createRevision(4, todayLate),
        createRevision(3, todayEarly),
        createRevision(2, yesterday),
        createRevision(1, older),
      ],
      now,
    );

    expect(groups).toHaveLength(3);
    expect(groups[0].label).toBe("Today");
    expect(groups[0].revisions.map((r) => r.revisionId)).toEqual([4, 3]);
    expect(groups[1].label).toBe("Yesterday");
    expect(groups[1].revisions.map((r) => r.revisionId)).toEqual([2]);
    expect(groups[2].revisions.map((r) => r.revisionId)).toEqual([1]);
  });
});

describe("PieceHistory", () => {
  it("expands the most recent day by default and collapses older days until clicked", async () => {
    const today = new Date();
    const earlierDay = new Date(today);
    earlierDay.setDate(today.getDate() - 3);

    getPieceHistoryMock.mockResolvedValue([
      createRevision(3, today.toISOString()),
      createRevision(2, earlierDay.toISOString()),
      createRevision(1, earlierDay.toISOString()),
    ]);

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(<PieceHistory isOpen pieceId="piece-1" />);
        await Promise.resolve();
      });

      expect(container.textContent).toContain("3 revisions across 2 days");
      expect(container.textContent).toContain("Revision 3");
      expect(container.textContent).not.toContain("Revision 2");

      const triggers = Array.from(
        container.querySelectorAll<HTMLButtonElement>(
          '[data-slot="collapsible-trigger"]',
        ),
      );
      expect(triggers).toHaveLength(2);

      act(() => {
        triggers[1].click();
      });

      expect(container.textContent).toContain("Revision 2");
      expect(container.textContent).toContain("Revision 1");

      act(() => {
        triggers[0].click();
      });

      expect(container.textContent).not.toContain("Revision 3");
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("renders DELETE badge and disables preview and revert buttons for DELETE revisions", async () => {
    const today = new Date();
    getPieceHistoryMock.mockResolvedValue([
      createRevision(3, today.toISOString(), "RESTORE"),
      createRevision(2, today.toISOString(), "DELETE"),
      createRevision(1, today.toISOString(), "DEFAULT"),
    ]);

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(<PieceHistory isOpen pieceId="piece-1" />);
        await Promise.resolve();
      });

      expect(container.textContent).toContain("Delete");

      const previewButtons = Array.from(
        container.querySelectorAll<HTMLButtonElement>("button"),
      ).filter((btn) => btn.textContent.includes("Preview"));
      const revertButtons = Array.from(
        container.querySelectorAll<HTMLButtonElement>("button"),
      ).filter((btn) => btn.textContent.includes("Revert"));

      expect(previewButtons).toHaveLength(3);
      expect(revertButtons).toHaveLength(3);

      // Revision 3 (RESTORE, current): preview enabled, revert disabled
      expect(previewButtons[0].disabled).toBe(false);
      expect(revertButtons[0].disabled).toBe(true);

      // Revision 2 (DELETE): both preview and revert disabled
      expect(previewButtons[1].disabled).toBe(true);
      expect(revertButtons[1].disabled).toBe(true);

      // Revision 1 (DEFAULT): both preview and revert enabled
      expect(previewButtons[2].disabled).toBe(false);
      expect(revertButtons[2].disabled).toBe(false);
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });
});
