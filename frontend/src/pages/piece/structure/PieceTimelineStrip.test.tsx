/*
 * (C) 2026. - Rafael Urben
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PieceTimelineStrip from "@/pages/piece/structure/PieceTimelineStrip.tsx";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import type { PieceStructureDto } from "@/api/generated/openapi";

const sampleStructure: PieceStructureDto = {
  schemaVersion: 1,
  version: 3,
  totalBars: 8,
  meterChanges: [{ id: "m1", startBar: 1, numerator: 4, denominator: 4 }],
  tempoEvents: [
    { id: "t1", type: "SET", startBar: 1, startBeat: 1, targetBpm: 120 },
    {
      id: "t2",
      type: "RAMP",
      startBar: 5,
      startBeat: 1,
      endBar: 8,
      endBeat: 1,
      targetBpm: 150,
      curve: "EASE_IN",
    },
  ],
  repeatRules: [
    { id: "r1", startBar: 1, endBar: 4, repeatCount: 2, voltas: [] },
  ],
  pauseRules: [{ id: "p1", afterBar: 8 }],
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
};

describe("PieceTimelineStrip", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("renders sections, repeats, tempo sparkline and supports drag-to-repeat", () => {
    const spy = vi
      .spyOn(stompPublishingService, "pieceStructureCommand")
      .mockImplementation(() => undefined);

    act(() => {
      root.render(
        <PieceTimelineStrip
          pieceId="piece-1"
          structure={sampleStructure}
          canEdit={true}
        />,
      );
    });

    expect(container.textContent).toContain("Timeline (8 bars)");
    expect(container.textContent).toContain("Line 1");
    expect(container.textContent).toContain("×2");

    const bar5 = container.querySelector('[data-bar="5"]');
    const bar7 = container.querySelector('[data-bar="7"]');
    expect(bar5).not.toBeNull();
    expect(bar7).not.toBeNull();

    act(() => {
      bar5?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    act(() => {
      bar7?.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      bar7?.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });

    const repeatBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => /Repeat 5–7/i.test(b.textContent),
    );
    expect(repeatBtn).toBeDefined();

    act(() => {
      repeatBtn?.click();
    });

    expect(spy).toHaveBeenCalledWith("piece-1", {
      expectedVersion: 3,
      commandType: "UPSERT_REPEAT_RULE",
      payload: { startBar: 5, endBar: 7, repeatCount: 2, voltas: [] },
    });
  });
});
