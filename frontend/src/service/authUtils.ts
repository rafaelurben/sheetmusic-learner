/*
 * (C) 2026. - Rafael Urben
 */

import type { User } from "oidc-client-ts";
import type { AuthContextProps } from "react-oidc-context";

const SESSION_STATE_KEY = "sml_session_state";
const AUTO_LOGIN_ATTEMPTED_KEY = "sml_auto_login_attempted";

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
