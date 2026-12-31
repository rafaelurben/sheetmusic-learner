/*
 * (C) 2026. - Rafael Urben
 */
import { describe, expect, it } from "vitest";
import {
  computeCropViewportLayout,
  computePaddedCropBox,
  SECTION_CROP_PADDING_X,
  SECTION_CROP_PADDING_Y,
} from "@/components/player/sectionCropUtils.ts";

describe("sectionCropUtils", () => {
  it("applies default padding and clamps to [0, 1]", () => {
    const middle = computePaddedCropBox({
      posX1: 0.2,
      posY1: 0.2,
      posX2: 0.8,
      posY2: 0.4,
    });
    expect(middle).not.toBeNull();
    expect(middle?.cx1).toBeCloseTo(0.2 - 0.6 * SECTION_CROP_PADDING_X);
    expect(middle?.cx2).toBeCloseTo(0.8 + 0.6 * SECTION_CROP_PADDING_X);
    expect(middle?.cy1).toBeCloseTo(0.2 - 0.2 * SECTION_CROP_PADDING_Y);
    expect(middle?.cy2).toBeCloseTo(0.4 + 0.2 * SECTION_CROP_PADDING_Y);

    const edge = computePaddedCropBox({
      posX1: 0,
      posY1: 0,
      posX2: 1,
      posY2: 1,
    });
    expect(edge).toEqual({
      cx1: 0,
      cy1: 0,
      cx2: 1,
      cy2: 1,
      cropW: 1,
      cropH: 1,
    });
  });

  it("expands viewport to fill slot by showing more surrounding page context", () => {
    // Wide, short section in the middle of a tall portrait sheet:
    // width is the limiting axis, so height expands to fill the full 300px slot
    const layout = computeCropViewportLayout(800, 300, 1000, 2000, {
      posX1: 0.05,
      posY1: 0.4,
      posX2: 0.95,
      posY2: 0.5,
    });
    expect(layout).not.toBeNull();
    if (!layout) {
      throw new Error("Expected layout to be computed");
    }
    expect(layout.viewportWidth).toBeCloseTo(800);
    expect(layout.viewportHeight).toBeCloseTo(300);
    expect(layout.imgTop).toBeLessThan(0);
    expect(layout.highlightTopPct).toBeGreaterThan(0);
    expect(layout.highlightTopPct + layout.highlightHeightPct).toBeLessThan(
      100,
    );

    // Same section near top edge clamps imgTop to 0 (shows more page below)
    const topEdge = computeCropViewportLayout(800, 300, 1000, 2000, {
      posX1: 0.05,
      posY1: 0.0,
      posX2: 0.95,
      posY2: 0.1,
    });
    expect(topEdge).not.toBeNull();
    if (!topEdge) {
      throw new Error("Expected topEdge layout to be computed");
    }
    expect(topEdge.viewportHeight).toBeCloseTo(300);
    expect(topEdge.imgTop).toBeCloseTo(0);
    expect(topEdge.highlightTopPct).toBeCloseTo(0);

    // Narrow section in a wider slot expands width to show more page horizontally
    const narrow = computeCropViewportLayout(800, 300, 1000, 2000, {
      posX1: 0.1,
      posY1: 0.25,
      posX2: 0.9,
      posY2: 0.5,
    });
    expect(narrow).not.toBeNull();
    if (!narrow) {
      throw new Error("Expected narrow layout to be computed");
    }
    expect(narrow.viewportHeight).toBeCloseTo(300);
    expect(narrow.viewportWidth).toBeCloseTo(narrow.imgWidth);
    expect(narrow.imgLeft).toBeCloseTo(0);
  });

  it("returns null for degenerate dimensions or empty sections", () => {
    expect(
      computeCropViewportLayout(0, 300, 1000, 2000, {
        posX1: 0.1,
        posY1: 0.1,
        posX2: 0.5,
        posY2: 0.5,
      }),
    ).toBeNull();
    expect(
      computeCropViewportLayout(800, 300, 1000, 2000, {
        posX1: 0.5,
        posY1: 0.1,
        posX2: 0.5,
        posY2: 0.5,
      }),
    ).toBeNull();
  });
});
