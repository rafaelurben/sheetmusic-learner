/*
 * (C) 2026. - Rafael Urben
 */
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, vi } from "vitest";
import i18n, { LANGUAGE_STORAGE_KEY } from "@/i18n";

beforeEach(async () => {
  globalThis.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
  if (i18n.language !== "en") {
    await i18n.changeLanguage("en");
  }
});

// Keep tests isolated by resetting timers/mocks between test cases.
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
