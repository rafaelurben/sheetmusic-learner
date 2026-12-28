/*
 * (C) 2026. - Rafael Urben
 */
import { ResponseError } from "@/api/generated/openapi";
import i18n from "./index";

export interface BackendErrorInput {
  code?: string | null;
  message?: string | null;
  params?: Record<string, unknown> | null;
}

function translateDynamicKey(
  key: string,
  params?: Record<string, unknown>,
): string {
  const result = i18n.t(key as never, params as never) as unknown as string;
  return result;
}

function translateParams(
  params: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!params) {
    return {};
  }
  const translated: Record<string, unknown> = { ...params };
  if (typeof translated.resource === "string") {
    const resourceKey = `errors:resources.${translated.resource}`;
    if (i18n.exists(resourceKey)) {
      translated.resource = translateDynamicKey(resourceKey);
    }
  }
  return translated;
}

export function translateBackendError(input: BackendErrorInput): string {
  if (input.code) {
    const key = `errors:backend.${input.code}`;
    if (i18n.exists(key)) {
      return translateDynamicKey(key, translateParams(input.params));
    }
  }

  if (input.message && input.message.trim().length > 0) {
    return input.message;
  }

  return i18n.t("errors:unknown");
}

export function translateBackendErrorTitle(
  code: string | null | undefined,
  fallbackTitle: string | null | undefined,
): string {
  if (code) {
    const titleKey = `errors:backendTitles.${code}`;
    if (i18n.exists(titleKey)) {
      return translateDynamicKey(titleKey);
    }
  }
  if (fallbackTitle && fallbackTitle.trim().length > 0) {
    return fallbackTitle;
  }
  return i18n.t("errors:genericTitle");
}

export async function extractRestError(
  error: unknown,
  fallbackKey?: string,
): Promise<string> {
  if (error instanceof ResponseError) {
    try {
      const cloned = error.response.clone();
      const contentType = cloned.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        const body = (await cloned.json()) as Partial<BackendErrorInput> | null;
        if (body && (body.code || body.message)) {
          return translateBackendError({
            code: body.code,
            message: body.message,
            params: body.params,
          });
        }
      } else {
        const text = (await cloned.text()).trim();
        if (text.length > 0) {
          return text;
        }
      }
    } catch {
      // Ignore parse errors and fall back to status-based or generic message
    }

    const statusKey = `errors:http.${error.response.status}`;
    if (i18n.exists(statusKey)) {
      return translateDynamicKey(statusKey);
    }
  }

  if (fallbackKey && i18n.exists(fallbackKey)) {
    return translateDynamicKey(fallbackKey);
  }

  return i18n.t("errors:unknown");
}
