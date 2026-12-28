/*
 * (C) 2026. - Rafael Urben
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCcwIcon, SearchIcon, UsersIcon } from "lucide-react";
import { type UserDto } from "@/api/generated/openapi";
import { useAdminApi } from "@/api/useAuthenticatedApiClient.ts";
import { extractRestError } from "@/i18n/errorTranslation.ts";
import { matchesSearch } from "@/pages/overview/overviewUtils.ts";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/shadcn/components/ui/avatar.tsx";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import { Button } from "@/shadcn/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shadcn/components/ui/card.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { Spinner } from "@/shadcn/components/ui/spinner.tsx";
import { usePageTitle } from "@/zustand/pageTitleStore.ts";
import { toast } from "sonner";

function formatUserName(user: UserDto): string {
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ");
  if (fullName) {
    return fullName;
  }
  return user.email ?? user.id;
}

function getUserInitials(user: UserDto): string {
  const initials = [user.firstName?.[0], user.lastName?.[0]]
    .filter(Boolean)
    .join("")
    .toUpperCase();
  return initials || "?";
}

export default function AdminUsersPage() {
  const { t } = useTranslation(["admin", "common"]);
  usePageTitle(t("users.pageTitle"));

  const adminApi = useAdminApi();
  const [users, setUsers] = useState<UserDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadCount, setReloadCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    let cancelled = false;

    adminApi
      .adminGetUsers()
      .then((data) => {
        if (!cancelled) {
          setUsers(data);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to fetch users:", error);
        if (!cancelled) {
          void extractRestError(error, "admin:users.toast.loadError").then(
            (message) => {
              if (!cancelled) {
                toast.error(message);
              }
            },
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [adminApi, reloadCount]);

  const handleRefresh = useCallback(() => {
    setIsLoading(true);
    setReloadCount((count) => count + 1);
  }, []);

  const filteredUsers = useMemo(
    () =>
      users.filter((user) =>
        matchesSearch(
          [
            user.firstName ?? "",
            user.lastName ?? "",
            user.email ?? "",
            user.id,
          ],
          searchTerm,
        ),
      ),
    [users, searchTerm],
  );

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <UsersIcon className="size-5" />
            <span>{t("users.title")}</span>
            <Badge variant="secondary">{filteredUsers.length}</Badge>
          </CardTitle>
          <CardDescription>{t("users.description")}</CardDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isLoading}
        >
          <RefreshCcwIcon className="size-4" />
          {t("common:actions.refresh")}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="relative max-w-md">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            value={searchTerm}
            onChange={(event) => {
              setSearchTerm(event.target.value);
            }}
            placeholder={t("users.searchPlaceholder")}
            aria-label={t("users.searchAriaLabel")}
            className="pl-9"
          />
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Spinner className="size-6" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("users.empty")}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50 text-left text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{t("users.columns.user")}</th>
                  <th className="px-4 py-3">{t("users.columns.email")}</th>
                  <th className="px-4 py-3">{t("columns.id")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-accent/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar className="size-8">
                          <AvatarImage
                            src={user.avatarUrl}
                            alt={formatUserName(user)}
                          />
                          <AvatarFallback>
                            {getUserInitials(user)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-medium">
                          {formatUserName(user)}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {user.email ?? "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {user.id}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
