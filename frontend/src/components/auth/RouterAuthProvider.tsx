/*
 * (C) 2026. - Rafael Urben
 */

import { useMemo, type ReactNode } from "react";
import { AuthProvider, type AuthProviderProps } from "react-oidc-context";
import { useNavigate } from "react-router-dom";
import { WebStorageStateStore } from "oidc-client-ts";
import type { AppConfig } from "@/config/schema.ts";
import { getReturnToFromUser, markSessionActive } from "@/service/authUtils.ts";

export function RouterAuthProvider({
  appConfig,
  children,
}: Readonly<{
  appConfig: AppConfig;
  children: ReactNode;
}>) {
  const navigate = useNavigate();

  const oidcConfig: AuthProviderProps = useMemo(
    () => ({
      authority: appConfig.oidc.issuer,
      client_id: appConfig.oidc.clientId,
      scope: appConfig.oidc.scope,
      redirect_uri: globalThis.location.origin,
      post_logout_redirect_uri: globalThis.location.origin,
      automaticSilentRenew: true,
      onSigninCallback: (user) => {
        markSessionActive();
        const returnTo = getReturnToFromUser(user ?? undefined);
        void navigate(returnTo, { replace: true });
      },
      userStore: new WebStorageStateStore({ store: globalThis.localStorage }),
    }),
    [appConfig.oidc, navigate],
  );

  return <AuthProvider {...oidcConfig}>{children}</AuthProvider>;
}
