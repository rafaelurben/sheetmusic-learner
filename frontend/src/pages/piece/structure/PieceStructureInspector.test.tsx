/*
 * (C) 2026. - Rafael Urben
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PieceStructureInspector from "@/pages/piece/structure/PieceStructureInspector.tsx";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import { usePieceStore } from "@/zustand/pieceStore.ts";
import type { PieceDto } from "@/api/generated/openapi";

vi.mock("@/service/metronomeService.ts", () => ({
  metronomeService: {
    initializeAudioContext: vi.fn().mockResolvedValue(undefined),
    playMetronomePlaylist: vi.fn().mockReturnValue(() => undefined),
  },
}));

function createTestPiece(): PieceDto {
  return {
    id: "piece-1",
    title: "Test Piece",
    composer: "Composer",
    year: "2026",
    description: "",
    difficulty: "Easy",
    bpmRange: "120",
    isPublic: false,
    isDiscoverable: false,
    permissions: [],
    scoreSheets: [],
    structure: {
      schemaVersion: 1,
      version: 2,
      totalBars: 8,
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
          name: "Line 1",
          startBar: 1,
          endBar: 4,
          scoreSheetId: null,
          posX1: 0,
          posY1: 0,
          posX2: 1,
          posY2: 0.5,
        },
      ],
    },
  };
}

function findButtonByText(
  root: ParentNode,
  pattern: RegExp,
): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll("button")).find((btn) =>
    pattern.test(btn.textContent),
  );
}

function enableEditMode(root: ParentNode) {
  const editSwitch = root.querySelector<HTMLButtonElement>(
    "#piece-structure-edit-mode",
  );
  expect(editSwitch).not.toBeNull();
  act(() => {
    editSwitch?.click();
  });
}

describe("PieceStructureInspector", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    usePieceStore.getState().setPiece(createTestPiece());
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renders sections and switches to Meter tab to add a meter change", () => {
    const spy = vi
      .spyOn(stompPublishingService, "pieceStructureCommand")
      .mockImplementation(() => undefined);

    const piece = createTestPiece();
    act(() => {
      root.render(
        <PieceStructureInspector
          pieceId={piece.id}
          structure={piece.structure}
          canEdit={true}
        />,
      );
    });

    expect(container.textContent).toContain("Line 1");
    expect(container.textContent).toContain("8 bars");

    enableEditMode(container);

    const meterTab = findButtonByText(container, /Meter/i);
    expect(meterTab).toBeDefined();
    act(() => {
      meterTab?.click();
    });
    expect(container.textContent).toContain("4/4");

    const addMeterChangeBtn = findButtonByText(container, /Add meter change/i);
    act(() => {
      addMeterChangeBtn?.click();
    });

    const saveMeterBtn = findButtonByText(container, /^Add meter$/i);
    act(() => {
      saveMeterBtn?.click();
    });

    expect(spy).toHaveBeenCalledWith(
      "piece-1",
      expect.objectContaining({
        expectedVersion: 2,
        commandType: "UPSERT_METER_CHANGE",
      }),
    );
  });

  it("dispatches INSERT_BARS from BarShiftDialog", () => {
    const spy = vi
      .spyOn(stompPublishingService, "pieceStructureCommand")
      .mockImplementation(() => undefined);

    const piece = createTestPiece();
    act(() => {
      root.render(
        <PieceStructureInspector
          pieceId={piece.id}
          structure={piece.structure}
          canEdit={true}
        />,
      );
    });

    enableEditMode(container);

    const barsBtn = findButtonByText(container, /^Bars$/i);
    act(() => {
      barsBtn?.click();
    });

    const insertBtn = findButtonByText(document.body, /^Insert$/i);
    expect(insertBtn).toBeDefined();
    act(() => {
      insertBtn?.click();
    });

    expect(spy).toHaveBeenCalledWith("piece-1", {
      expectedVersion: 2,
      commandType: "INSERT_BARS",
      atBar: 1,
      count: 1,
    });
  });

  it("creates repeat and pause rules from the Repeats tab", () => {
    const spy = vi
      .spyOn(stompPublishingService, "pieceStructureCommand")
      .mockImplementation(() => undefined);

    const piece = createTestPiece();
    act(() => {
      root.render(
        <PieceStructureInspector
          pieceId={piece.id}
          structure={piece.structure}
          canEdit={true}
        />,
      );
    });

    enableEditMode(container);

    const repeatsTab = findButtonByText(container, /Repeats/i);
    act(() => {
      repeatsTab?.click();
    });

    const addRepeatRangeBtn = findButtonByText(container, /Add repeat range/i);
    act(() => {
      addRepeatRangeBtn?.click();
    });
    const saveRepeatBtn = findButtonByText(container, /Add repeat$/i);
    act(() => {
      saveRepeatBtn?.click();
    });

    expect(spy).toHaveBeenCalledWith("piece-1", {
      expectedVersion: 2,
      commandType: "UPSERT_REPEAT_RULE",
      startBar: 1,
      endBar: 8,
      repeatCount: 2,
      voltas: [],
    });

    const addPausePointBtn = findButtonByText(container, /Add pause point/i);
    act(() => {
      addPausePointBtn?.click();
    });
    const savePauseBtn = findButtonByText(container, /Add pause$/i);
    act(() => {
      savePauseBtn?.click();
    });

    expect(spy).toHaveBeenCalledWith("piece-1", {
      expectedVersion: 2,
      commandType: "UPSERT_PAUSE_RULE",
      afterBar: 8,
      onPass: null,
    });
  });

  it("creates a non-linear tempo ramp with selected curve template", () => {
    const spy = vi
      .spyOn(stompPublishingService, "pieceStructureCommand")
      .mockImplementation(() => undefined);

    const piece = createTestPiece();
    act(() => {
      root.render(
        <PieceStructureInspector
          pieceId={piece.id}
          structure={piece.structure}
          canEdit={true}
        />,
      );
    });

    enableEditMode(container);

    const tempoTab = findButtonByText(container, /Tempo/i);
    act(() => {
      tempoTab?.click();
    });

    const addRampBtn = findButtonByText(container, /Accel\. \/ Rit\./i);
    act(() => {
      addRampBtn?.click();
    });

    const easeInBtn = findButtonByText(container, /^Ease In$/i);
    expect(easeInBtn).toBeDefined();
    act(() => {
      easeInBtn?.click();
    });

    const saveTempoBtn = findButtonByText(container, /Add tempo$/i);
    act(() => {
      saveTempoBtn?.click();
    });

    expect(spy).toHaveBeenCalledWith(
      "piece-1",
      expect.objectContaining({
        expectedVersion: 2,
        commandType: "UPSERT_TEMPO_EVENT",
        type: "RAMP",
        curve: "EASE_IN",
      }),
    );
  });

  it("adds a volta ending when creating a repeat rule", () => {
    const spy = vi
      .spyOn(stompPublishingService, "pieceStructureCommand")
      .mockImplementation(() => undefined);

    const piece = createTestPiece();
    act(() => {
      root.render(
        <PieceStructureInspector
          pieceId={piece.id}
          structure={piece.structure}
          canEdit={true}
        />,
      );
    });

    enableEditMode(container);

    const repeatsTab = findButtonByText(container, /Repeats/i);
    act(() => {
      repeatsTab?.click();
    });

    const addRepeatRangeBtn = findButtonByText(container, /Add repeat range/i);
    act(() => {
      addRepeatRangeBtn?.click();
    });

    const addEndingBtn = findButtonByText(container, /Add ending/i);
    expect(addEndingBtn).toBeDefined();
    act(() => {
      addEndingBtn?.click();
    });

    const saveRepeatBtn = findButtonByText(container, /Add repeat$/i);
    act(() => {
      saveRepeatBtn?.click();
    });

    expect(spy).toHaveBeenCalledWith(
      "piece-1",
      expect.objectContaining({
        expectedVersion: 2,
        commandType: "UPSERT_REPEAT_RULE",
        startBar: 1,
        endBar: 8,
        repeatCount: 2,
        voltas: [
          expect.objectContaining({
            passes: [1],
            startBar: 8,
            endBar: 8,
          }) as Record<string, unknown>,
        ],
      }),
    );
  });

  it("switches tab and highlights the selected element from the timeline", () => {
    const piece = createTestPiece();
    piece.structure.repeatRules = [
      {
        id: "r1",
        startBar: 1,
        endBar: 6,
        repeatCount: 2,
        voltas: [{ id: "v1", passes: [1], startBar: 3, endBar: 4 }],
      },
    ];
    usePieceStore.getState().setPiece(piece);
    const onClearSelection = vi.fn();

    act(() => {
      root.render(
        <PieceStructureInspector
          pieceId={piece.id}
          structure={piece.structure}
          canEdit={true}
          selectedElement={{ type: "meter", id: "m1" }}
          onClearSelection={onClearSelection}
        />,
      );
    });

    expect(
      container
        .querySelector('[role="tab"][aria-selected="true"]')
        ?.textContent.trim(),
    ).toMatch(/^Meter/);
    expect(
      container.querySelector('[data-selected="true"]')?.textContent,
    ).toContain("4/4");

    act(() => {
      root.render(
        <PieceStructureInspector
          pieceId={piece.id}
          structure={piece.structure}
          canEdit={true}
          selectedElement={{ type: "tempo", id: "t1" }}
          onClearSelection={onClearSelection}
        />,
      );
    });

    expect(
      container
        .querySelector('[role="tab"][aria-selected="true"]')
        ?.textContent.trim(),
    ).toMatch(/^Tempo/);
    expect(
      container.querySelector('[data-selected="true"]')?.textContent,
    ).toContain("120 BPM");

    act(() => {
      root.render(
        <PieceStructureInspector
          pieceId={piece.id}
          structure={piece.structure}
          canEdit={true}
          selectedElement={{ type: "volta", id: "v1", repeatRuleId: "r1" }}
          onClearSelection={onClearSelection}
        />,
      );
    });

    expect(
      container
        .querySelector('[role="tab"][aria-selected="true"]')
        ?.textContent.trim(),
    ).toMatch(/^Repeats/);
    const selectedNodes = container.querySelectorAll('[data-selected="true"]');
    expect(selectedNodes).toHaveLength(2);
    expect(selectedNodes[1].textContent).toContain("1. Bars 3–4");

    // Clicking another tab manually clears the timeline selection
    const sectionsTab = findButtonByText(container, /^Sections/);
    act(() => {
      sectionsTab?.click();
    });
    expect(onClearSelection).toHaveBeenCalledTimes(1);
  });

  it("selects an element on the timeline when starting to edit it in the sidebar", () => {
    const piece = createTestPiece();
    piece.structure.repeatRules = [
      { id: "r1", startBar: 1, endBar: 6, repeatCount: 2, voltas: [] },
    ];
    usePieceStore.getState().setPiece(piece);
    const onSelectElement = vi.fn();

    act(() => {
      root.render(
        <PieceStructureInspector
          pieceId={piece.id}
          structure={piece.structure}
          canEdit={true}
          onSelectElement={onSelectElement}
        />,
      );
    });

    enableEditMode(container);

    // Edit meter change
    act(() => {
      findButtonByText(container, /^Meter/)?.click();
    });
    act(() => {
      container
        .querySelector<HTMLButtonElement>(
          'button[aria-label="Edit meter at bar 1"]',
        )
        ?.click();
    });
    expect(onSelectElement).toHaveBeenLastCalledWith({
      type: "meter",
      id: "m1",
    });

    // Edit tempo event
    act(() => {
      findButtonByText(container, /^Tempo/)?.click();
    });
    act(() => {
      container
        .querySelector<HTMLButtonElement>(
          'button[aria-label="Edit tempo at bar 1"]',
        )
        ?.click();
    });
    expect(onSelectElement).toHaveBeenLastCalledWith({
      type: "tempo",
      id: "t1",
    });

    // Edit repeat rule
    act(() => {
      findButtonByText(container, /^Repeats/)?.click();
    });
    act(() => {
      container
        .querySelector<HTMLButtonElement>(
          'button[aria-label="Edit repeat 1-6"]',
        )
        ?.click();
    });
    expect(onSelectElement).toHaveBeenLastCalledWith({
      type: "repeat",
      id: "r1",
    });
  });
});
