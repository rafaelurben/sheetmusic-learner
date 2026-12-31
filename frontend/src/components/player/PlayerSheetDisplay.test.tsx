/*
 * (C) 2026. - Rafael Urben
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PieceDto } from "@/api/generated/openapi";
import { useMainStore } from "@/zustand/mainStore.ts";
import PlayerSheetDisplay from "@/components/player/PlayerSheetDisplay.tsx";

function createPiece(overrides?: Partial<PieceDto>): PieceDto {
  return {
    id: "piece-1",
    title: "Test Piece",
    composer: "Composer",
    year: "2026",
    description: "",
    difficulty: "Medium",
    bpmRange: "120",
    isPublic: true,
    isDiscoverable: true,
    permissions: [],
    scoreSheets: [
      {
        id: "sheet-1",
        position: 0,
        title: "Page 1",
        imageUrl: "https://example.test/page1.png",
      },
      {
        id: "sheet-2",
        position: 1,
        title: "Page 2",
        imageUrl: "https://example.test/page2.png",
      },
    ],
    structure: {
      schemaVersion: 1,
      version: 0,
      totalBars: 16,
      meterChanges: [{ id: "m1", startBar: 1, numerator: 4, denominator: 4 }],
      tempoEvents: [
        { id: "t1", type: "SET", startBar: 1, startBeat: 1, targetBpm: 120 },
      ],
      repeatRules: [],
      pauseRules: [],
      sections: [
        {
          id: "s1",
          position: 0,
          name: "Section 1",
          startBar: 1,
          endBar: 4,
          scoreSheetId: "sheet-1",
          posX1: 0.05,
          posY1: 0.05,
          posX2: 0.95,
          posY2: 0.45,
        },
        {
          id: "s2",
          position: 1,
          name: "Section 2",
          startBar: 5,
          endBar: 8,
          scoreSheetId: "sheet-1",
          posX1: 0.05,
          posY1: 0.5,
          posX2: 0.95,
          posY2: 0.95,
        },
        {
          id: "s3",
          position: 2,
          name: "Section 3",
          startBar: 9,
          endBar: 12,
          scoreSheetId: "sheet-2",
          posX1: 0.05,
          posY1: 0.05,
          posX2: 0.95,
          posY2: 0.45,
        },
        {
          id: "s4",
          position: 3,
          name: "Section 4",
          startBar: 13,
          endBar: 16,
          scoreSheetId: null,
          posX1: 0.05,
          posY1: 0.5,
          posX2: 0.95,
          posY2: 0.95,
        },
      ],
    },
    ...overrides,
  };
}

describe("PlayerSheetDisplay", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    useMainStore.setState({
      sectionHighlightingEnabled: true,
      sheetDisplayMode: "alternating",
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  function renderDisplay(
    props: Partial<Parameters<typeof PlayerSheetDisplay>[0]> = {},
  ) {
    const piece = props.piece ?? createPiece();
    act(() => {
      root.render(
        <PlayerSheetDisplay
          piece={piece}
          currentSectionId="s1"
          nextSectionId="s2"
          sectionPlaybackState={null}
          {...props}
        />,
      );
    });
  }

  it("renders full page mode with both current and same-page next section highlights", () => {
    useMainStore.setState({ sheetDisplayMode: "full" });
    renderDisplay({ currentSectionId: "s1", nextSectionId: "s2" });

    const rootEl = container.querySelector('[data-display-mode="full"]');
    expect(rootEl).not.toBeNull();
    expect(container.querySelectorAll("img")).toHaveLength(1);
    expect(container.querySelector("#section-highlight")).not.toBeNull();
    expect(container.querySelector('[data-highlight="next"]')).not.toBeNull();

    // When next section is on another page, only current highlight is shown
    renderDisplay({ currentSectionId: "s2", nextSectionId: "s3" });
    expect(container.querySelector("#section-highlight")).not.toBeNull();
    expect(container.querySelector('[data-highlight="next"]')).toBeNull();
  });

  it("merges stacked mode into one view when next follows current on same page, and splits otherwise", () => {
    useMainStore.setState({ sheetDisplayMode: "stacked" });

    // s1 -> s2: consecutive and same page (sheet-1) -> merged single view
    renderDisplay({ currentSectionId: "s1", nextSectionId: "s2" });
    expect(
      container
        .querySelector('[data-display-mode="stacked"]')
        ?.getAttribute("data-layout"),
    ).toBe("merged");
    expect(container.querySelectorAll("img")).toHaveLength(1);
    expect(
      container
        .querySelector('[data-slot="top"]')
        ?.getAttribute("data-secondary-section-id"),
    ).toBe("s2");

    // s2 -> s1: same page, but NOT following in section order (e.g. repeat jump) -> split
    renderDisplay({ currentSectionId: "s2", nextSectionId: "s1" });
    expect(
      container
        .querySelector('[data-display-mode="stacked"]')
        ?.getAttribute("data-layout"),
    ).toBe("split");
    expect(
      container
        .querySelector('[data-slot="top"]')
        ?.getAttribute("data-section-id"),
    ).toBe("s2");
    expect(
      container
        .querySelector('[data-slot="bottom"]')
        ?.getAttribute("data-section-id"),
    ).toBe("s1");

    // s2 -> s3: consecutive, but different pages (sheet-1 -> sheet-2) -> split
    renderDisplay({ currentSectionId: "s2", nextSectionId: "s3" });
    expect(
      container
        .querySelector('[data-display-mode="stacked"]')
        ?.getAttribute("data-layout"),
    ).toBe("split");

    const topSlot = container.querySelector('[data-slot="top"]');
    const bottomSlot = container.querySelector('[data-slot="bottom"]');

    expect(topSlot?.getAttribute("data-section-id")).toBe("s2");
    expect(topSlot?.getAttribute("data-active")).toBe("true");
    expect(bottomSlot?.getAttribute("data-section-id")).toBe("s3");
    expect(bottomSlot?.getAttribute("data-active")).toBe("false");

    // Cross-sheet images
    const imgs = container.querySelectorAll("img");
    expect(imgs.item(0).getAttribute("src")).toBe(
      "https://example.test/page1.png",
    );
    expect(imgs.item(1).getAttribute("src")).toBe(
      "https://example.test/page2.png",
    );
  });

  it("keeps the upcoming section stationary in alternating mode and resets on jump", () => {
    useMainStore.setState({ sheetDisplayMode: "alternating" });
    const piece = createPiece();

    // Start: s1 (top, active), s2 (bottom, next)
    renderDisplay({ piece, currentSectionId: "s1", nextSectionId: "s2" });
    expect(
      container
        .querySelector('[data-slot="top"]')
        ?.getAttribute("data-section-id"),
    ).toBe("s1");
    expect(
      container.querySelector('[data-slot="top"]')?.getAttribute("data-active"),
    ).toBe("true");
    expect(
      container
        .querySelector('[data-slot="bottom"]')
        ?.getAttribute("data-section-id"),
    ).toBe("s2");

    // Advance to s2 -> s2 stays in bottom (now active), top updates to s3
    renderDisplay({ piece, currentSectionId: "s2", nextSectionId: "s3" });
    expect(
      container
        .querySelector('[data-slot="bottom"]')
        ?.getAttribute("data-section-id"),
    ).toBe("s2");
    expect(
      container
        .querySelector('[data-slot="bottom"]')
        ?.getAttribute("data-active"),
    ).toBe("true");
    expect(
      container
        .querySelector('[data-slot="top"]')
        ?.getAttribute("data-section-id"),
    ).toBe("s3");
    expect(
      container.querySelector('[data-slot="top"]')?.getAttribute("data-active"),
    ).toBe("false");

    // Advance to s3 -> s3 stays in top (now active), bottom updates to end-of-piece
    renderDisplay({ piece, currentSectionId: "s3", nextSectionId: undefined });
    expect(
      container
        .querySelector('[data-slot="top"]')
        ?.getAttribute("data-section-id"),
    ).toBe("s3");
    expect(
      container.querySelector('[data-slot="top"]')?.getAttribute("data-active"),
    ).toBe("true");
    expect(
      container
        .querySelector('[data-slot="bottom"]')
        ?.getAttribute("data-slot-kind"),
    ).toBe("end-of-piece");

    // Jump to unrelated section s1 -> resets active slot to top
    renderDisplay({ piece, currentSectionId: "s1", nextSectionId: "s2" });
    expect(
      container
        .querySelector('[data-slot="top"]')
        ?.getAttribute("data-section-id"),
    ).toBe("s1");
    expect(
      container.querySelector('[data-slot="top"]')?.getAttribute("data-active"),
    ).toBe("true");
  });

  it("shows repeat and pause cues inside the active slot and renders single view without end-of-piece in stacked mode", () => {
    useMainStore.setState({ sheetDisplayMode: "stacked" });
    renderDisplay({
      currentSectionId: "s1",
      nextSectionId: "s1",
      willRepeat: true,
      willPauseAfter: true,
    });

    expect(
      container
        .querySelector('[data-display-mode="stacked"]')
        ?.getAttribute("data-layout"),
    ).toBe("single");
    const topSlot = container.querySelector('[data-slot="top"]');
    const bottomSlot = container.querySelector('[data-slot="bottom"]');

    expect(topSlot?.querySelector('[data-cue="repeat"]')).not.toBeNull();
    expect(topSlot?.querySelector('[data-cue="pause"]')).not.toBeNull();
    // No end-of-piece placeholder or duplicate section in stacked mode
    expect(bottomSlot).toBeNull();
  });

  it("falls back to full page when current section has no scoreSheetId", () => {
    useMainStore.setState({ sheetDisplayMode: "alternating" });
    renderDisplay({ currentSectionId: "s4", nextSectionId: undefined });

    expect(
      container.querySelector('[data-display-mode="full"]'),
    ).not.toBeNull();
  });
});
