/*
 * (C) 2026. - Rafael Urben
 */

import { useEffect, useMemo } from "react";
import { useAuth, type AuthContextProps } from "react-oidc-context";
import {
  AdminApi,
  BaseAPI,
  Configuration,
  PiecesApi,
  RoomsApi,
  UsersApi,
} from "@/api/generated/openapi";
import { toast } from "sonner";
import { startLogin } from "@/service/authUtils.ts";

const SESSION_EXPIRED_TOAST_ID = "auth-session-expired";

let latestAuth: AuthContextProps | null = null;
let inFlightSilentRenew: Promise<string | null> | null = null;

async function attemptSilentRenew(
  auth: Pick<AuthContextProps, "signinSilent">,
): Promise<string | null> {
  inFlightSilentRenew ??= auth
    .signinSilent()
    .then((user) => user?.access_token ?? null)
    .catch((error: unknown) => {
      console.warn("Silent token renewal failed on 401:", error);
      return null;
    })
    .finally(() => {
      inFlightSilentRenew = null;
    });

  return inFlightSilentRenew;
}

function buildHeaders(
  initHeaders: HeadersInit | undefined,
  token: string | undefined,
): Headers {
  const headers = new Headers(initHeaders);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return headers;
}

async function authenticatedFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const token = latestAuth?.user?.access_token;

  let response = await fetch(input, {
    ...init,
    headers: buildHeaders(init?.headers, token),
  });

  if (response.status === 401 && latestAuth) {
    const renewedToken = await attemptSilentRenew(latestAuth);
    if (renewedToken) {
      response = await fetch(input, {
        ...init,
        headers: buildHeaders(init?.headers, renewedToken),
      });
    }
  }

  if (response.status >= 400) {
    console.log("API request error:", response);
    if (response.status === 401) {
      toast.error("Your session expired. Redirecting to login...", {
        id: SESSION_EXPIRED_TOAST_ID,
      });
      if (latestAuth) {
        void startLogin(latestAuth);
      }
    } else if (response.status === 403) {
      toast.error("Access denied!");
    } else if (response.status === 404) {
      toast.warning("Resource not found.");
    } else if (response.status >= 500) {
      toast.error("Internal Server Error. This shouldn't have happened.");
    }
  }

  return response;
}

function useAuthenticatedApiClient<T extends BaseAPI>(
  apiClass: new (config: Configuration) => T,
): T {
  const auth = useAuth();

  useEffect(() => {
    latestAuth = auth;
  }, [auth]);

  return useMemo(() => {
    const config = new Configuration({
      basePath: globalThis.location.origin,
      fetchApi: authenticatedFetch,
    });

    return new apiClass(config);
  }, [apiClass]);
}

export function useUsersApi() {
  return useAuthenticatedApiClient(UsersApi);
}

export function usePiecesApi() {
  return useAuthenticatedApiClient(PiecesApi);
}

export function useRoomsApi() {
  return useAuthenticatedApiClient(RoomsApi);
}

export function useAdminApi() {
  return useAuthenticatedApiClient(AdminApi);
}
