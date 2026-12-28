import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import i18n from "@/i18n";
import App from "./App.tsx";
import { BrowserRouter } from "react-router-dom";
import { loadConfig } from "@/config";
import type { AppConfig } from "@/config/schema";
import { TooltipProvider } from "@/shadcn/components/ui/tooltip.tsx";
import ErrorPage from "@/pages/error/ErrorPage.tsx";
import { Toaster } from "sonner";
import { CloudAlertIcon, RefreshCcwIcon } from "lucide-react";
import { RouterAuthProvider } from "@/components/auth/RouterAuthProvider.tsx";

async function bootstrap() {
  console.info(`Frontend version: ${__APP_VERSION__}`);

  const rootElement = document.getElementById("root");
  if (!rootElement) {
    throw new Error("Root element #root not found");
  }

  let appConfig: AppConfig;
  try {
    appConfig = await loadConfig();
  } catch (error) {
    console.error("Failed to load configuration:", error);
    createRoot(rootElement).render(
      <StrictMode>
        <ErrorPage
          title={i18n.t("errors:backendUnavailable.title")}
          description={i18n.t("errors:backendUnavailable.description")}
          icon={<CloudAlertIcon />}
          action={() => {
            globalThis.location.reload();
          }}
          actionLabel={i18n.t("common:actions.refresh")}
          actionIcon={<RefreshCcwIcon />}
        />
      </StrictMode>,
    );
    return;
  }

  createRoot(rootElement).render(
    <StrictMode>
      <BrowserRouter>
        <RouterAuthProvider appConfig={appConfig}>
          <TooltipProvider>
            <App />
          </TooltipProvider>
        </RouterAuthProvider>
      </BrowserRouter>
      <Toaster position="top-right" closeButton={true} richColors={true} />
    </StrictMode>,
  );
}

await bootstrap();
