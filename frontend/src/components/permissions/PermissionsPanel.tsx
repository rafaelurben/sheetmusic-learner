/*
 * (C) 2026. - Rafael Urben
 */
import {
  type PermissionDto,
  PermissionType,
  ResponseError,
  type UserDto,
} from "@/api/generated/openapi";
import { useUsersApi } from "@/api/useAuthenticatedApiClient.ts";
import PermissionCard from "@/components/permissions/PermissionCard.tsx";
import VisibilityControls from "@/components/permissions/VisibilityControls.tsx";
import {
  getCurrentUserPermission,
  isOwnerPermission,
  type VisibilityState,
} from "@/service/permissionUtils.ts";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shadcn/components/ui/select.tsx";
import { useMainStore } from "@/zustand/mainStore.ts";
import { extractRestError } from "@/i18n/errorTranslation.ts";
import { SearchIcon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

interface PermissionsPanelProps {
  resourceLabel: "piece" | "room";
  permissions: PermissionDto[];
  isPublic: boolean;
  isDiscoverable: boolean;
  onVisibilityChange: (visibility: VisibilityState) => void;
  onAddPermission: (userId: string, permissionType: PermissionType) => void;
  onUpdatePermission: (userId: string, permissionType: PermissionType) => void;
  onRemovePermission: (userId: string) => void;
}

export default function PermissionsPanel({
  resourceLabel,
  permissions,
  isPublic,
  isDiscoverable,
  onVisibilityChange,
  onAddPermission,
  onUpdatePermission,
  onRemovePermission,
}: Readonly<PermissionsPanelProps>) {
  const { t } = useTranslation(["home", "common"]);
  const currentUserId = useMainStore((state) => state.currentUser?.id);
  const usersApi = useUsersApi();

  const [email, setEmail] = useState("");
  const [selectedRole, setSelectedRole] = useState<PermissionType | null>(null);
  const [searchResult, setSearchResult] = useState<UserDto | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const isOwner = isOwnerPermission(
    getCurrentUserPermission(permissions, currentUserId)?.permissionType,
  );

  const searchedUserAlreadyAdded =
    searchResult != null &&
    permissions.some((permission) => permission.user.id === searchResult.id);

  const handleSearchByEmail = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      toast.warning(t("home:permissions.enterEmailFirst"));
      return;
    }

    setIsSearching(true);
    try {
      const user = await usersApi.getUserByEmail({ email: trimmedEmail });
      setSearchResult(user);
      if (permissions.some((permission) => permission.user.id === user.id)) {
        toast.info(t("home:permissions.userAlreadyHasAccess"));
      } else {
        toast.success(t("home:permissions.userFound"));
      }
    } catch (error: unknown) {
      setSearchResult(null);
      if (error instanceof ResponseError && error.response.status === 404) {
        toast.error(t("home:permissions.userNotFound"));
      } else {
        console.error("Failed to search user by email:", error);
        toast.error(
          await extractRestError(error, "home:permissions.searchFailed"),
        );
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddPermission = () => {
    if (!searchResult || !selectedRole) {
      return;
    }

    onAddPermission(searchResult.id, selectedRole);
    setEmail("");
    setSearchResult(null);
    setSelectedRole(null);
  };

  return (
    <div className="space-y-2 overflow-y-scroll px-4">
      <VisibilityControls
        idPrefix={resourceLabel}
        resourceLabel={resourceLabel}
        isPublic={isPublic}
        isDiscoverable={isDiscoverable}
        editable={isOwner}
        onChange={onVisibilityChange}
      />

      {isOwner && (
        <div className="space-y-3 rounded-md border p-3">
          <div className="text-sm font-medium">
            {t("home:permissions.addMember")}
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="email"
              value={email}
              placeholder={t("home:permissions.emailPlaceholder")}
              onChange={(event) => {
                setEmail(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void handleSearchByEmail();
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={isSearching}
              onClick={() => {
                void handleSearchByEmail();
              }}
            >
              <SearchIcon className="mr-2 size-4" />
              {t("common:actions.search")}
            </Button>
          </div>

          {searchResult && (
            <div className="space-y-2 rounded-md bg-muted p-3">
              <div className="text-sm">
                {searchResult.firstName} {searchResult.lastName}
              </div>
              <div className="text-xs text-muted-foreground">
                {searchResult.email}
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={selectedRole ?? undefined}
                  onValueChange={(value) => {
                    setSelectedRole(value as PermissionType);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue
                      placeholder={t("home:permissions.selectRole")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={PermissionType.Owner}>
                      {t("common:permissions.OWNER")}
                    </SelectItem>
                    <SelectItem value={PermissionType.Editor}>
                      {t("common:permissions.EDITOR")}
                    </SelectItem>
                    <SelectItem value={PermissionType.Reader}>
                      {t("common:permissions.READER")}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  disabled={selectedRole == null || searchedUserAlreadyAdded}
                  onClick={handleAddPermission}
                >
                  {t("common:actions.confirm")}
                </Button>
              </div>
              {searchedUserAlreadyAdded && (
                <div className="text-xs text-muted-foreground">
                  {t(`home:permissions.alreadyHasRole.${resourceLabel}`)}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {permissions.map((permission) => (
        <PermissionCard
          key={permission.user.id}
          permission={permission}
          editable={isOwner && permission.user.id !== currentUserId}
          onPermissionTypeChange={onUpdatePermission}
          onRemove={onRemovePermission}
        />
      ))}
    </div>
  );
}
