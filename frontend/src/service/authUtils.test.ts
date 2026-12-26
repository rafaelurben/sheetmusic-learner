/*
 * (C) 2026. - Rafael Urben
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "oidc-client-ts";
import {
  getReturnToFromUser,
  getUserRoles,
  isAdminUser,
  markAutoLoginAttempted,
  markManualLogout,
  markSessionActive,
  sanitizeReturnTo,
  shouldAutoLogin,
  startLogin,
  startLogout,
} from "./authUtils";

describe("authUtils", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  describe("sanitizeReturnTo", () => {
    it("allows valid relative paths with query and hash", () => {
      expect(sanitizeReturnTo("/rooms/123?tab=chat#bottom")).toBe(
        "/rooms/123?tab=chat#bottom",
      );
      expect(sanitizeReturnTo("/")).toBe("/");
    });

    it("rejects protocol-relative or external URLs", () => {
      expect(sanitizeReturnTo("//evil.example/phish")).toBe("/");
      expect(sanitizeReturnTo("https://evil.example/phish")).toBe("/");
      expect(sanitizeReturnTo(undefined)).toBe("/");
      expect(sanitizeReturnTo(null)).toBe("/");
      expect(sanitizeReturnTo("")).toBe("/");
    });
  });

  describe("getReturnToFromUser", () => {
    it("extracts returnTo from OIDC user state", () => {
      const user = { state: { returnTo: "/pieces/abc" } } as unknown as User;
      expect(getReturnToFromUser(user)).toBe("/pieces/abc");
    });

    it("falls back to root when state is missing or unsafe", () => {
      expect(getReturnToFromUser(undefined)).toBe("/");
      expect(
        getReturnToFromUser({
          state: { returnTo: "https://example.com" },
        } as unknown as User),
      ).toBe("/");
    });
  });

  describe("auto-login session state", () => {
    it("does not auto-login for first-time visitors", () => {
      expect(shouldAutoLogin()).toBe(false);
    });

    it("auto-logins when session was active and not yet attempted", () => {
      markSessionActive();
      expect(shouldAutoLogin()).toBe(true);

      markAutoLoginAttempted();
      expect(shouldAutoLogin()).toBe(false);
    });

    it("does not auto-login after manual logout", () => {
      markSessionActive();
      markManualLogout();
      expect(shouldAutoLogin()).toBe(false);
    });
  });

  describe("startLogin and startLogout", () => {
    it("passes sanitized returnTo in signinRedirect state", async () => {
      const signinRedirect = vi.fn().mockResolvedValue(undefined);
      await startLogin({ signinRedirect }, "/rooms/42");
      expect(signinRedirect).toHaveBeenCalledWith({
        state: { returnTo: "/rooms/42" },
      });
    });

    it("marks manual logout before calling signoutRedirect", async () => {
      markSessionActive();
      const signoutRedirect = vi.fn().mockResolvedValue(undefined);
      await startLogout({ signoutRedirect });
      expect(shouldAutoLogin()).toBe(false);
      expect(signoutRedirect).toHaveBeenCalledTimes(1);
    });
  });

  describe("getUserRoles and isAdminUser", () => {
    function createJwt(payload: Record<string, unknown>): string {
      const header = btoa(JSON.stringify({ alg: "none" }));
      const body = btoa(JSON.stringify(payload));
      return `${header}.${body}.sig`;
    }

    it("extracts roles from profile array claim", () => {
      const user = { profile: { roles: ["ADMIN", "USER"] } } as unknown as User;
      expect(getUserRoles(user)).toEqual(["ADMIN", "USER"]);
      expect(isAdminUser(user)).toBe(true);
    });

    it("extracts roles from profile string claim", () => {
      const user = { profile: { roles: "ADMIN" } } as unknown as User;
      expect(getUserRoles(user)).toEqual(["ADMIN"]);
      expect(isAdminUser(user)).toBe(true);
    });

    it("falls back to access token JWT payload when profile omits roles", () => {
      const user = {
        profile: { sub: "123" },
        access_token: createJwt({ sub: "123", roles: ["ADMIN"] }),
      } as unknown as User;
      expect(getUserRoles(user)).toEqual(["ADMIN"]);
      expect(isAdminUser(user)).toBe(true);
    });

    it("returns false for non-admin or missing user", () => {
      expect(isAdminUser(undefined)).toBe(false);
      expect(isAdminUser(null)).toBe(false);
      expect(
        isAdminUser({ profile: { roles: ["USER"] } } as unknown as User),
      ).toBe(false);
    });
  });
});
