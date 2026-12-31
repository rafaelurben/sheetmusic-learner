/*
 * (C) 2026. - Rafael Urben
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SectionDto } from "@/api/generated/openapi";
import { TooltipProvider } from "@/shadcn/components/ui/tooltip.tsx";
import { useMainStore } from "@/zustand/mainStore.ts";
import PlayerPlaybackControls from "./PlayerPlaybackControls.tsx";

const SECTIONS: SectionDto[] = [
  {
    id: "sec-1",
    name: "Intro",
    position: 0,
    startBar: 1,
    endBar: 8,
    scoreSheetId: "sheet-1",
    posX1: 0,
    posY1: 0,
    posX2: 1,
    posY2: 0.5,
  },
  {
    id: "sec-2",
    name: "Chorus",
    position: 1,
    startBar: 9,
    endBar: 16,
    scoreSheetId: "sheet-1",
    posX1: 0,
    posY1: 0.5,
    posX2: 1,
    posY2: 1,
  },
];

describe("PlayerPlaybackControls keyboard shortcuts", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    useMainStore.setState({
      showMetronome: false,
      showTimeline: false,
      sectionHighlightingEnabled: true,
      shortcutGuideOpen: false,
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  function renderControls(
    overrides: Partial<Parameters<typeof PlayerPlaybackControls>[0]> = {},
  ) {
    const callbacks = {
      onPlay: vi.fn(),
      onPause: vi.fn(),
      onTempoMultiplierChange: vi.fn(),
      onCountInChange: vi.fn(),
      onSectionChange: vi.fn(),
      onBarChange: vi.fn(),
      onFullscreenToggle: vi.fn(),
    };

    const props: Parameters<typeof PlayerPlaybackControls>[0] = {
      playing: false,
      readonly: false,
      tempoMultiplier: 1,
      countIn: true,
      sections: SECTIONS,
      currentSection: SECTIONS[0],
      currentBar: 4,
      totalBars: 16,
      allowFullScreen: true,
      isFullScreen: false,
      ...callbacks,
      ...overrides,
    };

    act(() => {
      root.render(
        <TooltipProvider>
          <PlayerPlaybackControls {...props} />
        </TooltipProvider>,
      );
    });

    return props;
  }

  function pressKey(key: string, init: KeyboardEventInit = {}) {
    act(() => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", {
          key,
          bubbles: true,
          cancelable: true,
          ...init,
        }),
      );
    });
  }

  it("handles playback, section, bar, restart, and speed shortcuts", () => {
    const props = renderControls({
      currentSection: SECTIONS[1],
      currentBar: 10,
    });

    pressKey("p");
    expect(props.onPlay).toHaveBeenCalledTimes(1);

    pressKey("j");
    expect(props.onSectionChange).toHaveBeenCalledWith(0);

    pressKey("ArrowLeft");
    expect(props.onSectionChange).toHaveBeenCalledWith(0);

    pressKey(",");
    expect(props.onBarChange).toHaveBeenCalledWith(9);

    pressKey(".");
    expect(props.onBarChange).toHaveBeenCalledWith(11);

    pressKey("r");
    expect(props.onBarChange).toHaveBeenCalledWith(1);

    // Speed stepping (including Swiss German AltGr + [)
    pressKey("[", { ctrlKey: true, altKey: true });
    expect(props.onTempoMultiplierChange).toHaveBeenCalledWith(0.95);

    pressKey("+");
    expect(props.onTempoMultiplierChange).toHaveBeenCalledWith(1.05);

    pressKey("0");
    expect(props.onTempoMultiplierChange).toHaveBeenCalledWith(1);
  });

  it("allows view shortcuts in readonly mode while blocking playback controls", () => {
    const props = renderControls({ readonly: true });

    pressKey("p");
    pressKey("l");
    pressKey(".");
    pressKey("r");
    pressKey("-");
    expect(props.onPlay).not.toHaveBeenCalled();
    expect(props.onSectionChange).not.toHaveBeenCalled();
    expect(props.onBarChange).not.toHaveBeenCalled();
    expect(props.onTempoMultiplierChange).not.toHaveBeenCalled();

    // View shortcuts still work
    pressKey("f");
    expect(props.onFullscreenToggle).toHaveBeenCalledTimes(1);

    pressKey("m");
    expect(useMainStore.getState().showMetronome).toBe(true);

    pressKey("t");
    expect(useMainStore.getState().showTimeline).toBe(true);

    pressKey("h");
    expect(useMainStore.getState().sectionHighlightingEnabled).toBe(false);
  });

  it("opens jump-to-bar popover with b and submits clamped bar number", () => {
    const props = renderControls({ currentBar: 4, totalBars: 16 });

    pressKey("b");

    const input = document.querySelector<HTMLInputElement>(
      'input[type="number"]',
    );
    expect(input).not.toBeNull();

    act(() => {
      const descriptor = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      );
      descriptor?.set?.call(input, "12");
      input?.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const form = input?.closest("form");
    act(() => {
      form?.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });

    expect(props.onBarChange).toHaveBeenCalledWith(12);
  });

  it("disables viewer shortcuts while the shortcut guide is open", () => {
    useMainStore.setState({ shortcutGuideOpen: true });
    const props = renderControls();

    pressKey("p");
    pressKey("f");
    expect(props.onPlay).not.toHaveBeenCalled();
    expect(props.onFullscreenToggle).not.toHaveBeenCalled();
  });

  it("renders view mode dropdown in display options popover", () => {
    useMainStore.setState({ sheetDisplayMode: "stacked" });
    renderControls();

    pressKey("d");

    const trigger = document.querySelector("#display-view-mode");
    expect(trigger).not.toBeNull();
    expect(trigger?.textContent).toContain("Current & next");
  });
});
