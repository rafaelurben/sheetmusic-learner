/*
 * (C) 2026. - Rafael Urben
 */
import { describe, expect, it } from "vitest";
import { ResponseError } from "@/api/generated/openapi";
import i18n from "./index";
import {
  extractRestError,
  translateBackendError,
  translateBackendErrorTitle,
} from "./errorTranslation";

describe("backend error translation with original-message fallback", () => {
  it("translates known backend error codes with parameters in EN and DE", async () => {
    expect(
      translateBackendError({
        code: "SCORESHEET_FILE_NOT_PNG",
        message: "Original fallback message",
        params: { filename: "song.pdf" },
      }),
    ).toBe('File "song.pdf" is not a PNG image. Only PNG files are accepted.');

    await i18n.changeLanguage("de");

    expect(
      translateBackendError({
        code: "SCORESHEET_FILE_NOT_PNG",
        message: "Original fallback message",
        params: { filename: "song.pdf" },
      }),
    ).toBe(
      "Die Datei „song.pdf“ ist kein PNG-Bild. Es werden nur PNG-Dateien akzeptiert.",
    );

    expect(
      translateBackendError({
        code: "PERMISSION_LAST_OWNER",
        message: "Piece must always have at least one owner",
        params: { resource: "piece" },
      }),
    ).toBe("Dieses Stück muss immer mindestens eine:n Eigentümer:in haben.");
  });

  it("falls back to original backend message when code is unknown or missing", async () => {
    await i18n.changeLanguage("de");

    expect(
      translateBackendError({
        code: "UNMAPPED_FUTURE_CODE",
        message: "Detailed server message",
      }),
    ).toBe("Detailed server message");

    expect(
      translateBackendError({
        message: "Plain fallback message",
      }),
    ).toBe("Plain fallback message");

    expect(translateBackendError({})).toBe(
      "Ein unerwarteter Fehler ist aufgetreten.",
    );
  });

  it("translates backend error titles and falls back to provided title", async () => {
    await i18n.changeLanguage("de");

    expect(
      translateBackendErrorTitle("CONFLICT_OPTIMISTIC_LOCK", "Conflict"),
    ).toBe("Konflikt");

    expect(
      translateBackendErrorTitle("UNKNOWN_CODE", "Custom Fallback Title"),
    ).toBe("Custom Fallback Title");
  });

  it("extracts and translates structured JSON ErrorDto from ResponseError", async () => {
    await i18n.changeLanguage("de");

    const jsonResponse = new Response(
      JSON.stringify({
        code: "PIECE_DELETE_IN_USE",
        message:
          "Cannot delete piece because it is still used in at least one room.",
      }),
      {
        status: 400,
        headers: { "content-type": "application/json" },
      },
    );
    const error = new ResponseError(
      jsonResponse,
      "Response returned an error code",
    );

    await expect(extractRestError(error)).resolves.toBe(
      "Das Stück kann nicht gelöscht werden, da es noch in mindestens einem Raum verwendet wird.",
    );
  });

  it("falls back to original message in JSON ErrorDto when code is unmapped", async () => {
    await i18n.changeLanguage("de");

    const jsonResponse = new Response(
      JSON.stringify({
        code: "BAD_REQUEST",
        message: "Meter change startBar out of range: 99",
      }),
      {
        status: 400,
        headers: { "content-type": "application/json" },
      },
    );
    const error = new ResponseError(
      jsonResponse,
      "Response returned an error code",
    );

    await expect(extractRestError(error)).resolves.toBe(
      "Meter change startBar out of range: 99",
    );
  });
});
