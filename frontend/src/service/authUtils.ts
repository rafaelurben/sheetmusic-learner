/*
 * (C) 2026. - Rafael Urben
 */

import type { User } from "oidc-client-ts";
import type { AuthContextProps } from "react-oidc-context";

const SESSION_STATE_KEY = "sml_session_state";
const AUTO_LOGIN_ATTEMPTED_KEY = "sml_auto_login_attempted";

export const ADMIN_ROLE = "ADMIN";

function extractRolesFromRecord(
  record: Record<string, unknown> | undefined,
): string[] {
  const rawRoles = record?.roles;
  if (Array.isArray(rawRoles)) {
    return rawRoles
      .filter((role): role is string => typeof role === "string")
      .map((role) => role.trim())
      .filter((role) => role.length > 0);
  }
  if (typeof rawRoles === "string") {
    const trimmed = rawRoles.trim();
    return trimmed.length > 0 ? [trimmed] : [];
  }
  return [];
}

function decodeJwtPayload(token?: string): Record<string, unknown> | undefined {
  if (!token) {
    return undefined;
  }
  const parts = token.split(".");
  if (parts.length < 2) {
    return undefined;
  }
  try {
    const base64 = parts[1].replaceAll("-", "+").replaceAll("_", "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const json = globalThis.atob(padded);
    const parsed: unknown = JSON.parse(json);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Ignore malformed or opaque access tokens
  }
  return undefined;
}

export function getUserRoles(user?: User | null): string[] {
  if (!user) {
    return [];
  }
  const profileRoles = extractRolesFromRecord(user.profile);
  if (profileRoles.length > 0) {
    return profileRoles;
  }
  return extractRolesFromRecord(decodeJwtPayload(user.access_token));
}

export function isAdminUser(user?: User | null): boolean {
  return getUserRoles(user).includes(ADMIN_ROLE);
}

export interface AuthRedirectState {
  returnTo?: string;
}

export function getCurrentRelativeUrl(): string {
  return `${globalThis.location.pathname}${globalThis.location.search}${globalThis.location.hash}`;
}

export function sanitizeReturnTo(returnTo: unknown): string {
  if (
    typeof returnTo === "string" &&
    returnTo.startsWith("/") &&
    !returnTo.startsWith("//")
  ) {
    return returnTo;
  }
  return "/";
}

export function getReturnToFromUser(user?: User | null): string {
  const state = user?.state as AuthRedirectState | undefined;
  return sanitizeReturnTo(state?.returnTo);
}

export function markSessionActive(): void {
  try {
    globalThis.localStorage.setItem(SESSION_STATE_KEY, "active");
    globalThis.sessionStorage.removeItem(AUTO_LOGIN_ATTEMPTED_KEY);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function markManualLogout(): void {
  try {
    globalThis.localStorage.setItem(SESSION_STATE_KEY, "logged_out");
    globalThis.sessionStorage.removeItem(AUTO_LOGIN_ATTEMPTED_KEY);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function shouldAutoLogin(): boolean {
  try {
    return (
      globalThis.localStorage.getItem(SESSION_STATE_KEY) === "active" &&
      globalThis.sessionStorage.getItem(AUTO_LOGIN_ATTEMPTED_KEY) !== "true"
    );
  } catch {
    return false;
  }
}

export function markAutoLoginAttempted(): void {
  try {
    globalThis.sessionStorage.setItem(AUTO_LOGIN_ATTEMPTED_KEY, "true");
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function startLogin(
  auth: Pick<AuthContextProps, "signinRedirect">,
  returnTo?: string,
): Promise<void> {
  const target = sanitizeReturnTo(returnTo ?? getCurrentRelativeUrl());
  return auth.signinRedirect({
    state: { returnTo: target } satisfies AuthRedirectState,
  });
}

export function startLogout(
  auth: Pick<AuthContextProps, "signoutRedirect">,
): Promise<void> {
  markManualLogout();
  return auth.signoutRedirect();
}
