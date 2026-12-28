/*
 * (C) 2026. - Rafael Urben
 */
import { useTranslation } from "react-i18next";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/shadcn/components/ui/avatar";
import { type PermissionDto, PermissionType } from "@/api/generated/openapi";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shadcn/components/ui/select.tsx";
import { Card, CardContent } from "@/shadcn/components/ui/card.tsx";
import DeleteButton from "@/components/deleteButton.tsx";

interface PermissionCardProps {
  permission: PermissionDto;
  editable: boolean;
  onPermissionTypeChange?: (
    userId: string,
    permissionType: PermissionType,
  ) => void;
  onRemove?: (userId: string) => void;
}

const getInitials = (firstName?: string | null, lastName?: string | null) => {
  return `${firstName?.[0] ?? "?"}${lastName?.[0] ?? "?"}`;
};

export default function PermissionCard({
  permission,
  editable,
  onPermissionTypeChange,
  onRemove,
}: Readonly<PermissionCardProps>) {
  const { t } = useTranslation(["home", "common"]);

  return (
    <Card className="border-2">
      <CardContent className="flex flex-wrap items-center gap-3">
        <Avatar className="size-8">
          <AvatarImage src={permission.user.avatarUrl} />
          <AvatarFallback>
            {getInitials(permission.user.firstName, permission.user.lastName)}
          </AvatarFallback>
        </Avatar>
        <div className="text-sm">
          <div className="font-medium">
            {permission.user.firstName} {permission.user.lastName}
          </div>
          <div className="text-muted-foreground">{permission.user.email}</div>
        </div>
        <div className="flex grow justify-end gap-3">
          <Select
            value={permission.permissionType}
            disabled={!editable}
            onValueChange={(value) => {
              onPermissionTypeChange?.(
                permission.user.id,
                value as PermissionType,
              );
            }}
          >
            <SelectTrigger className="w-32">
              <SelectValue />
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
          {editable && (
            <DeleteButton
              title={t("home:permissions.removeUserTitle")}
              size="normal"
              variant="outline"
              action={() => {
                onRemove?.(permission.user.id);
              }}
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
}
