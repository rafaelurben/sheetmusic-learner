/*
 * (C) 2026. - Rafael Urben
 */
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { PieceMetadataFields } from "@/components/dialogs/PieceMetadataFields.tsx";
import {
  hasPieceMetadataErrors,
  type PieceMetadataFormValues,
  validatePieceMetadata,
} from "@/components/dialogs/pieceMetadataValidation.ts";

const emptyValues: PieceMetadataFormValues = {
  title: "",
  composer: "",
  year: "",
  description: "",
  difficulty: "",
  bpmRange: "",
};

describe("validatePieceMetadata", () => {
  it("flags all required fields when empty and allows empty bpmRange", () => {
    const errors = validatePieceMetadata(emptyValues);

    expect(hasPieceMetadataErrors(errors)).toBe(true);
    expect(errors).toEqual({
      title: "Title is required.",
      composer: "Composer is required.",
      year: "Year is required.",
      description: "Description is required.",
      difficulty: "Difficulty is required.",
    });
    expect(errors.bpmRange).toBeUndefined();
  });

  it("passes validation when all required fields are filled and bpmRange is empty", () => {
    const errors = validatePieceMetadata({
      title: "Moonlight Sonata",
      composer: "Beethoven",
      year: "1801",
      description: "Piano Sonata No. 14",
      difficulty: "Advanced",
      bpmRange: "",
    });

    expect(hasPieceMetadataErrors(errors)).toBe(false);
  });
});

describe("PieceMetadataFields", () => {
  it("applies shadcn invalid styles and field errors for invalid required fields", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      const errors = validatePieceMetadata(emptyValues);

      act(() => {
        root.render(
          <PieceMetadataFields
            idPrefix="test-piece"
            values={emptyValues}
            errors={errors}
            touched={{}}
            showAllErrors={true}
            onChange={vi.fn()}
            onBlur={vi.fn()}
          />,
        );
      });

      const titleInput =
        container.querySelector<HTMLInputElement>("#test-piece-title");
      const bpmInput = container.querySelector<HTMLInputElement>(
        "#test-piece-bpmRange",
      );

      expect(titleInput?.required).toBe(true);
      expect(titleInput?.getAttribute("aria-invalid")).toBe("true");
      expect(
        titleInput
          ?.closest('[data-slot="field"]')
          ?.getAttribute("data-invalid"),
      ).toBe("true");

      expect(bpmInput?.required).toBe(false);
      expect(bpmInput?.getAttribute("aria-invalid")).toBeNull();
      expect(
        bpmInput?.closest('[data-slot="field"]')?.getAttribute("data-invalid"),
      ).toBeNull();

      const errorNodes = container.querySelectorAll(
        '[data-slot="field-error"]',
      );
      expect(errorNodes).toHaveLength(5);
      expect(container.textContent).toContain("Title is required.");
      expect(container.textContent).toContain("(optional)");
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });
});
