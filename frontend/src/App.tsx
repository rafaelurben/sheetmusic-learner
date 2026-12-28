import { lazy, Suspense, useEffect } from "react";
import { useAuth } from "react-oidc-context";
import { useTranslation } from "react-i18next";
import { Spinner } from "@/shadcn/components/ui/spinner.tsx";
import {
  markAutoLoginAttempted,
  markSessionActive,
  shouldAutoLogin,
  startLogin,
} from "@/service/authUtils.ts";

const AppAuthenticated = lazy(() => import("@/AppAuthenticated.tsx"));
const AppUnauthenticated = lazy(() => import("@/AppUnauthenticated.tsx"));

export default function App() {
  const auth = useAuth();
  const { t } = useTranslation("auth");

  // Keep session state active on user load & handle renewal/expiry events
  useEffect(() => {
    const removeUserLoaded = auth.events.addUserLoaded(() => {
      markSessionActive();
    });

    const removeSilentRenewError = auth.events.addSilentRenewError((error) => {
      console.warn("Silent token renewal failed:", error);
    });

    const removeAccessTokenExpired = auth.events.addAccessTokenExpired(() => {
      console.warn("Access token expired, attempting silent renewal...");
      void auth.signinSilent().catch((error: unknown) => {
        console.warn("Silent renewal after expiry failed:", error);
        if (!auth.activeNavigator) {
          void startLogin(auth);
        }
      });
    });

    return () => {
      removeUserLoaded();
      removeSilentRenewError();
      removeAccessTokenExpired();
    };
  }, [auth]);

  // Automatically log back in if the user previously had an active session and did not manually log out
  useEffect(() => {
    if (
      !auth.isLoading &&
      !auth.activeNavigator &&
      !auth.isAuthenticated &&
      !auth.error &&
      shouldAutoLogin()
    ) {
      markAutoLoginAttempted();
      void startLogin(auth);
    }
  }, [auth]);

  if (auth.isLoading || auth.activeNavigator) {
    return (
      <div className="bg-background flex min-h-svh w-full flex-col items-center justify-center gap-3 p-6">
        <Spinner className="size-6" />
        <p className="text-sm text-muted-foreground">
          {auth.activeNavigator === "signoutRedirect"
            ? t("signingOut")
            : t("signingIn")}
        </p>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="bg-background flex min-h-svh w-full flex-col items-center justify-center gap-3 p-6">
          <Spinner className="size-6" />
        </div>
      }
    >
      {auth.isAuthenticated ? <AppAuthenticated /> : <AppUnauthenticated />}
    </Suspense>
  );
}
