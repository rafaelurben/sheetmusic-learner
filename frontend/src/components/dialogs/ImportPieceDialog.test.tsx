/*
 * (C) 2026. - Rafael Urben
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ImportPieceDialog } from "@/components/dialogs/ImportPieceDialog.tsx";
import { toast } from "sonner";

const mockNavigate = vi.fn();
const mockImportPiece = vi.fn();

vi.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock("@/api/useAuthenticatedApiClient.ts", () => ({
  usePiecesApi: () => ({
    importPiece: mockImportPiece,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

function setInputFiles(input: HTMLInputElement, files: File[]) {
  const dataTransfer = {
    files: Object.assign(files, {
      item: (index: number) => files[index] ?? null,
    }),
  };
  Object.defineProperty(input, "files", {
    value: dataTransfer.files,
    configurable: true,
  });
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("ImportPieceDialog", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    mockNavigate.mockReset();
    mockImportPiece.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  function renderDialog(onOpenChange = vi.fn()) {
    act(() => {
      root.render(
        <ImportPieceDialog open={true} onOpenChange={onOpenChange} />,
      );
    });
  }

  it("rejects non-zip files client-side", () => {
    renderDialog();

    const input =
      document.querySelector<HTMLInputElement>("#import-piece-file");
    if (!input) throw new Error("Expected file input");

    act(() => {
      setInputFiles(input, [
        new File(["hello"], "notes.txt", { type: "text/plain" }),
      ]);
    });

    const alert = document.querySelector('[role="alert"]');
    expect(alert?.textContent).toMatch(/only \.zip/i);

    const submitButton = document.querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    );
    expect(submitButton?.disabled).toBe(true);
  });

  it("uploads a valid zip archive and navigates to the imported piece", async () => {
    const onOpenChange = vi.fn();
    mockImportPiece.mockResolvedValue({ id: "imported-piece-123" });

    renderDialog(onOpenChange);

    const input =
      document.querySelector<HTMLInputElement>("#import-piece-file");
    if (!input) throw new Error("Expected file input");
    const zipFile = new File(["PK\x03\x04"], "sonata.zip", {
      type: "application/zip",
    });

    act(() => {
      setInputFiles(input, [zipFile]);
    });

    const form = document.querySelector("form");
    if (!form) throw new Error("Expected form");

    await act(async () => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
      await Promise.resolve();
    });

    expect(mockImportPiece).toHaveBeenCalledWith({ file: zipFile });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(toast.success).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith("/pieces/imported-piece-123");
  });

  it("shows error toast when import fails", async () => {
    mockImportPiece.mockRejectedValue(new Error("Upload failed"));

    renderDialog();

    const input =
      document.querySelector<HTMLInputElement>("#import-piece-file");
    if (!input) throw new Error("Expected file input");
    const zipFile = new File(["PK\x03\x04"], "sonata.zip", {
      type: "application/zip",
    });

    act(() => {
      setInputFiles(input, [zipFile]);
    });

    const form = document.querySelector("form");
    if (!form) throw new Error("Expected form");

    await act(async () => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
      await Promise.resolve();
    });

    expect(toast.error).toHaveBeenCalled();
  });
});
