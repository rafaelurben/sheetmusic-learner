/*
 * (C) 2026. - Rafael Urben
 */
import { useCallback, useEffect, useState } from "react";
import type { ScoreSheetDto } from "@/api/generated/openapi";

export interface ImageDimensions {
  width: number;
  height: number;
}

export function usePreloadScoreSheets(scoreSheets: ScoreSheetDto[]) {
  const [dimensionsById, setDimensionsById] = useState<
    Record<string, ImageDimensions>
  >({});

  const registerDimensions = useCallback(
    (scoreSheetId: string, width: number, height: number) => {
      if (width <= 0 || height <= 0) {
        return;
      }
      setDimensionsById((prev) => {
        const existing = prev[scoreSheetId] as ImageDimensions | undefined;
        if (existing?.width === width && existing.height === height) {
          return prev;
        }
        return {
          ...prev,
          [scoreSheetId]: { width, height },
        };
      });
    },
    [],
  );

  useEffect(() => {
    if (scoreSheets.length === 0) {
      return;
    }

    let cancelled = false;
    const preloadedImages: HTMLImageElement[] = [];

    for (const sheet of scoreSheets) {
      const img = new Image();
      const handleLoad = () => {
        if (cancelled) return;
        registerDimensions(sheet.id, img.naturalWidth, img.naturalHeight);
      };
      img.addEventListener("load", handleLoad);
      img.src = sheet.imageUrl;
      if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
        handleLoad();
      }
      preloadedImages.push(img);
    }

    return () => {
      cancelled = true;
      for (const img of preloadedImages) {
        img.src = "";
      }
    };
  }, [scoreSheets, registerDimensions]);

  return { dimensionsById, registerDimensions };
}
