import { useEffect } from "react";
import AppUnauthenticated from "@/AppUnauthenticated.tsx";
import { useAuth } from "react-oidc-context";
import AppAuthenticated from "@/AppAuthenticated.tsx";
import { Spinner } from "@/shadcn/components/ui/spinner.tsx";
import {
  markAutoLoginAttempted,
  markSessionActive,
  shouldAutoLogin,
  startLogin,
} from "@/service/authUtils.ts";

export default function App() {
  const auth = useAuth();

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
            ? "Signing out..."
            : "Signing in..."}
        </p>
      </div>
    );
  }

  if (auth.isAuthenticated) {
    return <AppAuthenticated />;
  }

  return <AppUnauthenticated />;
}
