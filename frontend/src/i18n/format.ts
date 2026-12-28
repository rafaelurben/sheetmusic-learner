/*
 * (C) 2026. - Rafael Urben
 */
import i18n, { resolveSupportedLanguage } from "./index";

export function getActiveLocale(): string {
  return resolveSupportedLanguage(i18n.resolvedLanguage ?? i18n.language);
}

export function formatDateTime(
  value: Date | string | number,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat(getActiveLocale(), options).format(date);
}

export function formatTime(
  value: Date | string | number,
  options: Intl.DateTimeFormatOptions = {
    hour: "2-digit",
    minute: "2-digit",
  },
): string {
  return formatDateTime(value, options);
}

export function formatNumber(
  value: number,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(getActiveLocale(), options).format(value);
}
