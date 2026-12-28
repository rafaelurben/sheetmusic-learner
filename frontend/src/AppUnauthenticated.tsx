import { useAuth } from "react-oidc-context";
import { useLocation } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shadcn/components/ui/card.tsx";
import { FieldError } from "@/shadcn/components/ui/field.tsx";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Separator } from "@/shadcn/components/ui/separator.tsx";
import {
  ExternalLinkIcon,
  FileMusicIcon,
  HistoryIcon,
  LogInIcon,
  Music2Icon,
  Share2Icon,
  UsersIcon,
} from "lucide-react";
import { startLogin } from "@/service/authUtils.ts";
import { getConfig } from "@/config";
import { LanguageSwitcherButton } from "@/components/i18n/LanguageSwitcher.tsx";

const GITHUB_REPO_URL = "https://github.com/rafaelurben/sheetmusic-learner";
const GITHUB_RELEASES_URL =
  "https://github.com/rafaelurben/sheetmusic-learner/releases";
const IMPRESSUM_URL = "https://www.rafaelurben.ch/impressum";

export default function AppUnauthenticated() {
  const auth = useAuth();
  const location = useLocation();
  const backendVersion = getConfig()?.backendVersion;

  const isDeepLink = location.pathname !== "/";

  return (
    <div className="bg-background flex min-h-svh w-full flex-col items-center justify-center p-6 md:p-10">
      <div className="flex w-full max-w-3xl flex-col gap-6">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-primary text-primary-foreground flex aspect-square size-10 items-center justify-center rounded-lg">
              <Music2Icon className="size-5" />
            </div>
            <div className="flex flex-col leading-tight">
              <h1 className="text-xl font-semibold tracking-tight">
                sheetmusic-learner
              </h1>
              <span className="text-sm text-muted-foreground">
                by @rafaelurben
              </span>
            </div>
          </div>
          <LanguageSwitcherButton />
        </header>

        <Card>
          <CardHeader>
            <CardTitle>
              Collaboratively learn and practice sheet music
            </CardTitle>
            <CardDescription>
              An open-source web application for organizing score sheets,
              practicing together in real-time rooms, and keeping track of
              pieces and versions.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {isDeepLink && (
              <p className="rounded-md border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                Please sign in to open{" "}
                <span className="font-mono text-foreground">
                  {location.pathname}
                </span>
                . You will be redirected back automatically.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                onClick={() => void startLogin(auth)}
                disabled={
                  auth.isLoading || auth.activeNavigator === "signinSilent"
                }
              >
                <LogInIcon />
                Sign in
              </Button>
              <Button variant="outline" asChild>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub
                  <ExternalLinkIcon className="size-3.5" />
                </a>
              </Button>
              <Button variant="ghost" asChild>
                <a
                  href={GITHUB_RELEASES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <HistoryIcon className="size-4" />
                  Changelog
                </a>
              </Button>
            </div>

            {auth.error && (
              <FieldError>
                Sign-in error: {auth.error.source} — {auth.error.message}
              </FieldError>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <FileMusicIcon className="size-4 text-muted-foreground" />
                Score sheets
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Upload score sheets, mark sections with tempo and repeats, and
              browse revision history.
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <UsersIcon className="size-4 text-muted-foreground" />
                Practice rooms
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Practice together with synchronized playback, metronome timing,
              and live room chat.
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Share2Icon className="size-4 text-muted-foreground" />
                Sharing
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Keep pieces private, share by link, or collaborate with granular
              reader and editor permissions.
            </CardContent>
          </Card>
        </div>

        <Separator />

        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              Source on GitHub
            </a>
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              Releases &amp; Changelog
            </a>
            <a
              href={IMPRESSUM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              Impressum
            </a>
          </div>
          <div className="flex items-center gap-2">
            <span>Frontend {__APP_VERSION__}</span>
            {backendVersion && <span>· Backend {backendVersion}</span>}
          </div>
        </footer>
      </div>
    </div>
  );
}
