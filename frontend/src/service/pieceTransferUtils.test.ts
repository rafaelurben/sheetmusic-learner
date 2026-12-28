/*
 * (C) 2026. - Rafael Urben
 */
import { describe, expect, it, vi } from "vitest";
import {
  extractFilenameFromContentDisposition,
  sanitizeDownloadFilename,
  triggerBlobDownload,
} from "@/service/pieceTransferUtils.ts";

describe("pieceTransferUtils", () => {
  it("sanitizes titles into safe zip filenames", () => {
    expect(sanitizeDownloadFilename("Moonlight Sonata")).toBe(
      "sheetmusic-learner-moonlight-sonata.zip",
    );
    expect(sanitizeDownloadFilename("Für Elise (Op. 59)")).toBe(
      "sheetmusic-learner-fur-elise-op.-59.zip",
    );
    expect(sanitizeDownloadFilename("   ")).toBe(
      "sheetmusic-learner-piece.zip",
    );
  });

  it("extracts filename from Content-Disposition headers with fallback", () => {
    expect(
      extractFilenameFromContentDisposition(
        'attachment; filename="sheetmusic-learner-moonlight-sonata.zip"',
        "Fallback",
      ),
    ).toBe("sheetmusic-learner-moonlight-sonata.zip");

    expect(
      extractFilenameFromContentDisposition(
        "attachment; filename*=UTF-8''f%C3%BCr-elise.zip",
        "Fallback",
      ),
    ).toBe("für-elise.zip");

    expect(extractFilenameFromContentDisposition(null, "My Piece")).toBe(
      "sheetmusic-learner-my-piece.zip",
    );
  });

  it("triggers blob download and revokes object URL", () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-url");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockReturnValue(undefined);
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockReturnValue(undefined);

    triggerBlobDownload(new Blob(["zip"]), "test.zip");

    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-url");
  });
});
