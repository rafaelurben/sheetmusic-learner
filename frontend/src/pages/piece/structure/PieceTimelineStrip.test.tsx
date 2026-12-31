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
    // Multi-bar selection should not show single-bar Tempo/Meter buttons
    expect(
      Array.from(container.querySelectorAll("button")).some((b) =>
        /Tempo @|Meter @/i.test(b.textContent),
      ),
    ).toBe(false);

    act(() => {
      repeatBtn?.click();
    });

    expect(spy).toHaveBeenCalledWith("piece-1", {
      expectedVersion: 3,
      commandType: "UPSERT_REPEAT_RULE",
      startBar: 5,
      endBar: 7,
      repeatCount: 2,
      voltas: [],
    });
  });

  it("renders step tempo changes as vertical steps and supports quick tempo/meter creation", () => {
    const spy = vi
      .spyOn(stompPublishingService, "pieceStructureCommand")
      .mockImplementation(() => undefined);

    const stepStructure: PieceStructureDto = {
      ...sampleStructure,
      tempoEvents: [
        { id: "t1", type: "SET", startBar: 1, startBeat: 1, targetBpm: 100 },
        { id: "t2", type: "SET", startBar: 5, startBeat: 1, targetBpm: 160 },
      ],
    };

    act(() => {
      root.render(
        <PieceTimelineStrip
          pieceId="piece-1"
          structure={stepStructure}
          canEdit={true}
        />,
      );
    });

    // Bar 5 starts at x = 4 * 28 = 112.0; path should stay flat at y=20.0 up to 112.0 then jump to y=4.0 at 112.0
    const path = container.querySelector("svg path")?.getAttribute("d") ?? "";
    expect(path).toContain("L 112.0 20.0 L 112.0 4.0");

    // Click bar 3 to select single bar
    const bar3 = container.querySelector('[data-bar="3"]');
    act(() => {
      bar3?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      bar3?.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });

    // Open Tempo popover and submit
    const tempoBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => /Tempo @ 3/i.test(b.textContent),
    );
    expect(tempoBtn).toBeDefined();
    act(() => {
      tempoBtn?.click();
    });
    const addTempoBtn = Array.from(
      document.body.querySelectorAll("button"),
    ).find((b) => /^Add tempo$/i.test(b.textContent));
    expect(addTempoBtn).toBeDefined();
    act(() => {
      addTempoBtn?.click();
    });
    expect(spy).toHaveBeenCalledWith(
      "piece-1",
      expect.objectContaining({
        expectedVersion: 3,
        commandType: "UPSERT_TEMPO_EVENT",
        type: "SET",
        startBar: 3,
        startBeat: 1,
      }),
    );

    // Re-select bar 3 and add a meter change
    act(() => {
      bar3?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      bar3?.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });
    const meterBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => /Meter @ 3/i.test(b.textContent),
    );
    expect(meterBtn).toBeDefined();
    act(() => {
      meterBtn?.click();
    });
    const addMeterBtn = Array.from(
      document.body.querySelectorAll("button"),
    ).find((b) => /^Add meter$/i.test(b.textContent));
    expect(addMeterBtn).toBeDefined();
    act(() => {
      addMeterBtn?.click();
    });
    expect(spy).toHaveBeenCalledWith("piece-1", {
      expectedVersion: 3,
      commandType: "UPSERT_METER_CHANGE",
      startBar: 3,
      numerator: 4,
      denominator: 4,
    });
  });

  it("highlights activeBar and jumps to clicked bar in player mode", () => {
    const onBarClick = vi.fn();

    act(() => {
      root.render(
        <PieceTimelineStrip
          pieceId="piece-1"
          structure={sampleStructure}
          canEdit={false}
          activeBar={3}
          onBarClick={onBarClick}
        />,
      );
    });

    expect(container.textContent).toContain("Bar 3");
    expect(
      container.querySelector('[data-active-bar-indicator="3"]'),
    ).not.toBeNull();

    const bar6 = container.querySelector<HTMLElement>('[data-bar="6"]');
    act(() => {
      bar6?.click();
    });

    expect(onBarClick).toHaveBeenCalledWith(6);
  });

  it("renders volta brackets when repeat rules include endings", () => {
    const voltaStructure: PieceStructureDto = {
      ...sampleStructure,
      repeatRules: [
        {
          id: "r1",
          startBar: 1,
          endBar: 6,
          repeatCount: 2,
          voltas: [
            { id: "v1", passes: [1], startBar: 3, endBar: 4 },
            { id: "v2", passes: [2], startBar: 5, endBar: 6 },
          ],
        },
      ],
    };

    act(() => {
      root.render(
        <PieceTimelineStrip
          pieceId="piece-1"
          structure={voltaStructure}
          canEdit={false}
        />,
      );
    });

    expect(container.textContent).toContain("1.");
    expect(container.textContent).toContain("2.");
  });

  it("renders meter changes track spanning each time signature region", () => {
    const meterStructure: PieceStructureDto = {
      ...sampleStructure,
      meterChanges: [
        { id: "m1", startBar: 1, numerator: 4, denominator: 4 },
        { id: "m2", startBar: 5, numerator: 3, denominator: 4 },
      ],
    };

    act(() => {
      root.render(
        <PieceTimelineStrip
          pieceId="piece-1"
          structure={meterStructure}
          canEdit={false}
        />,
      );
    });

    const m1 = container.querySelector<HTMLElement>(
      '[data-meter-change-id="m1"]',
    );
    const m2 = container.querySelector<HTMLElement>(
      '[data-meter-change-id="m2"]',
    );

    expect(m1?.textContent).toBe("4/4");
    expect(m1?.style.left).toBe("0px");
    expect(m1?.style.width).toBe("110px");

    expect(m2?.textContent).toBe("3/4");
    expect(m2?.style.left).toBe("112px");
    expect(m2?.style.width).toBe("110px");
  });

  it("calls onSelectElement when clicking sections, meter changes, tempo events, repeats, and voltas", () => {
    const onSelectElement = vi.fn();
    const richStructure: PieceStructureDto = {
      ...sampleStructure,
      meterChanges: [
        { id: "m1", startBar: 1, numerator: 4, denominator: 4 },
        { id: "m2", startBar: 5, numerator: 3, denominator: 4 },
      ],
      repeatRules: [
        {
          id: "r1",
          startBar: 1,
          endBar: 6,
          repeatCount: 2,
          voltas: [{ id: "v1", passes: [1], startBar: 3, endBar: 4 }],
        },
      ],
    };

    act(() => {
      root.render(
        <PieceTimelineStrip
          pieceId="piece-1"
          structure={richStructure}
          canEdit={true}
          onSelectElement={onSelectElement}
        />,
      );
    });

    act(() => {
      container.querySelector<HTMLElement>('[data-section-id="s1"]')?.click();
    });
    expect(onSelectElement).toHaveBeenLastCalledWith({
      type: "section",
      id: "s1",
    });

    act(() => {
      container
        .querySelector<HTMLElement>('[data-meter-change-id="m2"]')
        ?.click();
    });
    expect(onSelectElement).toHaveBeenLastCalledWith({
      type: "meter",
      id: "m2",
    });

    act(() => {
      container
        .querySelector<SVGGElement>('[data-tempo-event-id="t2"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onSelectElement).toHaveBeenLastCalledWith({
      type: "tempo",
      id: "t2",
    });

    act(() => {
      container
        .querySelector<HTMLElement>('[data-repeat-rule-id="r1"]')
        ?.click();
    });
    expect(onSelectElement).toHaveBeenLastCalledWith({
      type: "repeat",
      id: "r1",
    });

    act(() => {
      container.querySelector<HTMLElement>('[data-volta-id="v1"]')?.click();
    });
    expect(onSelectElement).toHaveBeenLastCalledWith({
      type: "volta",
      id: "v1",
      repeatRuleId: "r1",
    });
  });

  it("auto-scrolls the timeline container during playback to keep activeBar visible", () => {
    const longStructure: PieceStructureDto = {
      ...sampleStructure,
      totalBars: 60,
    };

    act(() => {
      root.render(
        <PieceTimelineStrip
          pieceId="piece-1"
          structure={longStructure}
          canEdit={false}
          activeBar={1}
          autoScrollActiveBar={true}
        />,
      );
    });

    const scrollContainer = container.querySelector<HTMLDivElement>(
      '[data-timeline-scroll-container="true"]',
    );
    expect(scrollContainer).not.toBeNull();
    if (!scrollContainer) return;

    Object.defineProperty(scrollContainer, "clientWidth", {
      value: 200,
      configurable: true,
    });
    Object.defineProperty(scrollContainer, "scrollWidth", {
      value: 60 * 28,
      configurable: true,
    });
    scrollContainer.scrollLeft = 0;

    const scrollToSpy = vi.fn();
    scrollContainer.scrollTo = scrollToSpy;

    // Bar 30 is well beyond the 200px viewport (left = 29 * 28 = 812)
    act(() => {
      root.render(
        <PieceTimelineStrip
          pieceId="piece-1"
          structure={longStructure}
          canEdit={false}
          activeBar={30}
          autoScrollActiveBar={true}
        />,
      );
    });

    expect(scrollToSpy).toHaveBeenCalledWith({
      left: 29 * 28 - 200 * 0.25,
      behavior: "smooth",
    });

    // When autoScrollActiveBar is false (paused), changing activeBar does not auto-scroll
    scrollToSpy.mockClear();
    act(() => {
      root.render(
        <PieceTimelineStrip
          pieceId="piece-1"
          structure={longStructure}
          canEdit={false}
          activeBar={50}
          autoScrollActiveBar={false}
        />,
      );
    });

    expect(scrollToSpy).not.toHaveBeenCalled();
  });
});
