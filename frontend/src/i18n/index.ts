/*
 * (C) 2026. - Rafael Urben
 */
import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";

import enAdmin from "./locales/en/admin.json";
import enAuth from "./locales/en/auth.json";
import enCommon from "./locales/en/common.json";
import enErrors from "./locales/en/errors.json";
import enHome from "./locales/en/home.json";
import enPiece from "./locales/en/piece.json";
import enPlayer from "./locales/en/player.json";
import enPlayground from "./locales/en/playground.json";
import enRoom from "./locales/en/room.json";
import enShortcuts from "./locales/en/shortcuts.json";

import deAdmin from "./locales/de/admin.json";
import deAuth from "./locales/de/auth.json";
import deCommon from "./locales/de/common.json";
import deErrors from "./locales/de/errors.json";
import deHome from "./locales/de/home.json";
import dePiece from "./locales/de/piece.json";
import dePlayer from "./locales/de/player.json";
import dePlayground from "./locales/de/playground.json";
import deRoom from "./locales/de/room.json";
import deShortcuts from "./locales/de/shortcuts.json";

export const SUPPORTED_LANGUAGES = ["en", "de"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];
export type LanguagePreference = "system" | SupportedLanguage;

export const LANGUAGE_STORAGE_KEY = "sheetmusic-learner.language";

export const defaultNS = "common" as const;

export const resources = {
  en: {
    common: enCommon,
    auth: enAuth,
    home: enHome,
    piece: enPiece,
    room: enRoom,
    player: enPlayer,
    playground: enPlayground,
    admin: enAdmin,
    errors: enErrors,
    shortcuts: enShortcuts,
  },
  de: {
    common: deCommon,
    auth: deAuth,
    home: deHome,
    piece: dePiece,
    room: deRoom,
    player: dePlayer,
    playground: dePlayground,
    admin: deAdmin,
    errors: deErrors,
    shortcuts: deShortcuts,
  },
} as const;

export function isSupportedLanguage(
  value: string | null | undefined,
): value is SupportedLanguage {
  return value === "en" || value === "de";
}

export function resolveSupportedLanguage(
  raw: string | null | undefined,
): SupportedLanguage {
  if (!raw) {
    return "en";
  }
  const base = raw.toLowerCase().split("-")[0];
  return isSupportedLanguage(base) ? base : "en";
}

export function getBrowserDetectedLanguage(): SupportedLanguage {
  const candidates =
    typeof navigator !== "undefined"
      ? [...navigator.languages, navigator.language]
      : [];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const base = candidate.toLowerCase().split("-")[0];
    if (isSupportedLanguage(base)) {
      return base;
    }
  }
  return "en";
}

export function getLanguagePreference(): LanguagePreference {
  try {
    const stored = globalThis.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isSupportedLanguage(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage access errors (e.g. private mode)
  }
  return "system";
}

export async function setLanguagePreference(
  preference: LanguagePreference,
): Promise<void> {
  if (preference === "system") {
    try {
      globalThis.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
    const detected = getBrowserDetectedLanguage();
    await i18n.changeLanguage(detected);
    // Remove again in case any detector caches on changeLanguage
    try {
      globalThis.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
    return;
  }

  try {
    globalThis.localStorage.setItem(LANGUAGE_STORAGE_KEY, preference);
  } catch {
    // Ignore storage access errors
  }
  await i18n.changeLanguage(preference);
}

function syncDocumentLang(language: string | undefined) {
  if (typeof document !== "undefined") {
    document.documentElement.lang = resolveSupportedLanguage(language);
  }
}

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    defaultNS,
    ns: [
      "common",
      "auth",
      "home",
      "piece",
      "room",
      "player",
      "playground",
      "admin",
      "errors",
      "shortcuts",
    ],
    supportedLngs: [...SUPPORTED_LANGUAGES],
    nonExplicitSupportedLngs: true,
    fallbackLng: "en",
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: [],
    },
  })
  .then(() => {
    syncDocumentLang(i18n.resolvedLanguage ?? i18n.language);
  });

i18n.on("languageChanged", (lng) => {
  syncDocumentLang(lng);
});

export default i18n;
