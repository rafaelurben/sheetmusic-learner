/*
 * (C) 2026. - Rafael Urben
 */
import { describe, expect, it, vi } from "vitest";
import i18n, {
  getBrowserDetectedLanguage,
  getLanguagePreference,
  LANGUAGE_STORAGE_KEY,
  resolveSupportedLanguage,
  resources,
  setLanguagePreference,
} from "./index";

function collectKeysAndPlaceholders(
  obj: Record<string, unknown>,
  prefix = "",
): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      const placeholders = [...value.matchAll(/\{\{(\w+)\}\}/g)]
        .map((match) => match[1])
        .toSorted();
      result.set(fullKey, placeholders);
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const [nestedKey, nestedPlaceholders] of collectKeysAndPlaceholders(
        value as Record<string, unknown>,
        fullKey,
      )) {
        result.set(nestedKey, nestedPlaceholders);
      }
    }
  }
  return result;
}

describe("i18n configuration and locale preferences", () => {
  it("resolves regional language tags to supported base locales", () => {
    expect(resolveSupportedLanguage("de-CH")).toBe("de");
    expect(resolveSupportedLanguage("de-AT")).toBe("de");
    expect(resolveSupportedLanguage("DE")).toBe("de");
    expect(resolveSupportedLanguage("en-US")).toBe("en");
    expect(resolveSupportedLanguage("fr-CH")).toBe("en");
    expect(resolveSupportedLanguage(undefined)).toBe("en");
  });

  it("persists manual language overrides and syncs document.documentElement.lang", async () => {
    expect(getLanguagePreference()).toBe("system");

    await setLanguagePreference("de");
    expect(getLanguagePreference()).toBe("de");
    expect(globalThis.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("de");
    expect(i18n.resolvedLanguage).toBe("de");
    expect(document.documentElement.lang).toBe("de");

    await setLanguagePreference("en");
    expect(getLanguagePreference()).toBe("en");
    expect(globalThis.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("en");
    expect(i18n.resolvedLanguage).toBe("en");
    expect(document.documentElement.lang).toBe("en");
  });

  it("clears override when reset to system and uses browser language", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["de-CH", "en-US"]);

    await setLanguagePreference("en");
    expect(getLanguagePreference()).toBe("en");

    await setLanguagePreference("system");
    expect(getLanguagePreference()).toBe("system");
    expect(globalThis.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
    expect(getBrowserDetectedLanguage()).toBe("de");
    expect(i18n.resolvedLanguage).toBe("de");
    expect(document.documentElement.lang).toBe("de");
  });

  it("keeps EN and DE translation keys and interpolation placeholders in parity", () => {
    const namespaces = Object.keys(
      resources.en,
    ) as (keyof typeof resources.en)[];

    for (const ns of namespaces) {
      const enMap = collectKeysAndPlaceholders(resources.en[ns]);
      const deMap = collectKeysAndPlaceholders(resources.de[ns]);

      expect(
        [...deMap.keys()].toSorted(),
        `Key mismatch in namespace "${ns}"`,
      ).toEqual([...enMap.keys()].toSorted());

      for (const [key, enPlaceholders] of enMap.entries()) {
        expect(
          deMap.get(key),
          `Placeholder mismatch for "${ns}:${key}"`,
        ).toEqual(enPlaceholders);
      }
    }
  });
});
