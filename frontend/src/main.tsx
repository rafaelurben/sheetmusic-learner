import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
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

  let appConfig: AppConfig;
  try {
    appConfig = await loadConfig();
  } catch (error) {
    console.error("Failed to load configuration:", error);
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <ErrorPage
          title="Backend unavailable"
          description="Failed to load configuration. The system might be currently unavailable. Please try again later."
          icon={<CloudAlertIcon />}
          action={() => {
            globalThis.location.reload();
          }}
          actionLabel="Refresh"
          actionIcon={<RefreshCcwIcon />}
        />
      </StrictMode>,
    );
    return;
  }

  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  createRoot(document.getElementById("root")!).render(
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
