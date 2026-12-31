/*
 * (C) 2026. - Rafael Urben
 */
import type { SectionDto } from "@/api/generated/openapi";

export const SECTION_CROP_PADDING_X = 0.06;
export const SECTION_CROP_PADDING_Y = 0.08;

export interface PaddedCropBox {
  cx1: number;
  cy1: number;
  cx2: number;
  cy2: number;
  cropW: number;
  cropH: number;
}

export interface SectionBounds {
  posX1: number;
  posY1: number;
  posX2: number;
  posY2: number;
}

export interface OverlayRectPct {
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
}

export interface CropViewportLayout {
  viewportWidth: number;
  viewportHeight: number;
  imgWidth: number;
  imgHeight: number;
  imgLeft: number;
  imgTop: number;
  highlightLeftPct: number;
  highlightTopPct: number;
  highlightWidthPct: number;
  highlightHeightPct: number;
}

export function mergeSectionBounds(
  a: SectionBounds,
  b: SectionBounds,
): SectionBounds {
  return {
    posX1: Math.min(a.posX1, a.posX2, b.posX1, b.posX2),
    posY1: Math.min(a.posY1, a.posY2, b.posY1, b.posY2),
    posX2: Math.max(a.posX1, a.posX2, b.posX1, b.posX2),
    posY2: Math.max(a.posY1, a.posY2, b.posY1, b.posY2),
  };
}

export function computeOverlayRectPct(
  section: SectionBounds,
  layout: Pick<
    CropViewportLayout,
    | "viewportWidth"
    | "viewportHeight"
    | "imgWidth"
    | "imgHeight"
    | "imgLeft"
    | "imgTop"
  >,
): OverlayRectPct {
  const x1 = clamp01(Math.min(section.posX1, section.posX2));
  const x2 = clamp01(Math.max(section.posX1, section.posX2));
  const y1 = clamp01(Math.min(section.posY1, section.posY2));
  const y2 = clamp01(Math.max(section.posY1, section.posY2));

  return {
    leftPct:
      ((layout.imgLeft + x1 * layout.imgWidth) / layout.viewportWidth) * 100,
    topPct:
      ((layout.imgTop + y1 * layout.imgHeight) / layout.viewportHeight) * 100,
    widthPct: (((x2 - x1) * layout.imgWidth) / layout.viewportWidth) * 100,
    heightPct: (((y2 - y1) * layout.imgHeight) / layout.viewportHeight) * 100,
  };
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function computePaddedCropBox(
  section: Pick<SectionDto, "posX1" | "posY1" | "posX2" | "posY2">,
): PaddedCropBox | null {
  const x1 = clamp01(Math.min(section.posX1, section.posX2));
  const x2 = clamp01(Math.max(section.posX1, section.posX2));
  const y1 = clamp01(Math.min(section.posY1, section.posY2));
  const y2 = clamp01(Math.max(section.posY1, section.posY2));

  const sectionW = x2 - x1;
  const sectionH = y2 - y1;
  if (sectionW <= 0 || sectionH <= 0) {
    return null;
  }

  const padX = sectionW * SECTION_CROP_PADDING_X;
  const padY = sectionH * SECTION_CROP_PADDING_Y;

  const cx1 = clamp01(x1 - padX);
  const cx2 = clamp01(x2 + padX);
  const cy1 = clamp01(y1 - padY);
  const cy2 = clamp01(y2 + padY);

  return {
    cx1,
    cy1,
    cx2,
    cy2,
    cropW: cx2 - cx1,
    cropH: cy2 - cy1,
  };
}

export function computeCropViewportLayout(
  slotWidth: number,
  slotHeight: number,
  naturalWidth: number,
  naturalHeight: number,
  section: Pick<SectionDto, "posX1" | "posY1" | "posX2" | "posY2">,
): CropViewportLayout | null {
  if (
    slotWidth <= 0 ||
    slotHeight <= 0 ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return null;
  }

  const crop = computePaddedCropBox(section);
  if (!crop || crop.cropW <= 0 || crop.cropH <= 0) {
    return null;
  }

  const cropPixelWidth = crop.cropW * naturalWidth;
  const cropPixelHeight = crop.cropH * naturalHeight;
  const scale = Math.min(
    slotWidth / cropPixelWidth,
    slotHeight / cropPixelHeight,
  );

  const imgWidth = naturalWidth * scale;
  const imgHeight = naturalHeight * scale;
  const viewportWidth = Math.min(slotWidth, imgWidth);
  const viewportHeight = Math.min(slotHeight, imgHeight);

  const sectionCenterX = ((crop.cx1 + crop.cx2) / 2) * imgWidth;
  const sectionCenterY = ((crop.cy1 + crop.cy2) / 2) * imgHeight;
  const clampOffset = (desired: number, minOffset: number) =>
    Math.min(0, Math.max(minOffset, desired));

  const imgLeft = clampOffset(
    viewportWidth / 2 - sectionCenterX,
    viewportWidth - imgWidth,
  );
  const imgTop = clampOffset(
    viewportHeight / 2 - sectionCenterY,
    viewportHeight - imgHeight,
  );

  const overlay = computeOverlayRectPct(section, {
    viewportWidth,
    viewportHeight,
    imgWidth,
    imgHeight,
    imgLeft,
    imgTop,
  });

  return {
    viewportWidth,
    viewportHeight,
    imgWidth,
    imgHeight,
    imgLeft,
    imgTop,
    highlightLeftPct: overlay.leftPct,
    highlightTopPct: overlay.topPct,
    highlightWidthPct: overlay.widthPct,
    highlightHeightPct: overlay.heightPct,
  };
}
