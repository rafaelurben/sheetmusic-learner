import { useAuth } from "react-oidc-context";
import { useLocation } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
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
  const { t } = useTranslation(["auth", "common"]);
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
                {t("common:appName")}
              </h1>
              <span className="text-sm text-muted-foreground">
                {t("common:byAuthor")}
              </span>
            </div>
          </div>
          <LanguageSwitcherButton />
        </header>

        <Card>
          <CardHeader>
            <CardTitle>{t("auth:hero.title")}</CardTitle>
            <CardDescription>{t("auth:hero.description")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {isDeepLink && (
              <p className="rounded-md border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                <Trans
                  ns="auth"
                  i18nKey="deepLinkNotice"
                  values={{ path: location.pathname }}
                  components={{
                    path: <span className="font-mono text-foreground" />,
                  }}
                />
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
                {t("auth:signIn")}
              </Button>
              <Button variant="outline" asChild>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("auth:links.github")}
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
                  {t("auth:links.changelog")}
                </a>
              </Button>
            </div>

            {auth.error && (
              <FieldError>
                {t("auth:signInError", {
                  source: auth.error.source,
                  message: auth.error.message,
                })}
              </FieldError>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <FileMusicIcon className="size-4 text-muted-foreground" />
                {t("auth:features.scores.title")}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {t("auth:features.scores.description")}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <UsersIcon className="size-4 text-muted-foreground" />
                {t("auth:features.rooms.title")}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {t("auth:features.rooms.description")}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Share2Icon className="size-4 text-muted-foreground" />
                {t("auth:features.sharing.title")}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {t("auth:features.sharing.description")}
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
              {t("auth:links.sourceOnGithub")}
            </a>
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              {t("auth:links.releasesAndChangelog")}
            </a>
            <a
              href={IMPRESSUM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              {t("auth:links.impressum")}
            </a>
          </div>
          <div className="flex items-center gap-2">
            <span>
              {t("auth:versions.frontend", { version: __APP_VERSION__ })}
            </span>
            {backendVersion && (
              <span>
                {t("auth:versions.backend", { version: backendVersion })}
              </span>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
