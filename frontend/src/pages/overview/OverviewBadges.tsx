/*
 * (C) 2026. - Rafael Urben
 */
import { useTranslation } from "react-i18next";
import { PermissionType } from "@/api/generated/openapi";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import { getVisibilityInfo } from "@/pages/overview/overviewUtils.ts";
import {
  CrownIcon,
  EyeIcon,
  GlobeIcon,
  LinkIcon,
  LockIcon,
  PencilIcon,
} from "lucide-react";

interface RoleBadgeProps {
  permissionType: PermissionType;
}

export function RoleBadge({ permissionType }: Readonly<RoleBadgeProps>) {
  const { t } = useTranslation("common");

  switch (permissionType) {
    case PermissionType.Owner:
      return (
        <Badge variant="default">
          <CrownIcon />
          {t("permissions.OWNER")}
        </Badge>
      );
    case PermissionType.Editor:
      return (
        <Badge variant="secondary">
          <PencilIcon />
          {t("permissions.EDITOR")}
        </Badge>
      );
    case PermissionType.Reader:
      return (
        <Badge variant="outline">
          <EyeIcon />
          {t("permissions.READER")}
        </Badge>
      );
  }
}

interface VisibilityBadgeProps {
  isPublic: boolean;
  isDiscoverable: boolean;
}

export function VisibilityBadge({
  isPublic,
  isDiscoverable,
}: Readonly<VisibilityBadgeProps>) {
  const { t } = useTranslation(["home", "common"]);
  const visibility = getVisibilityInfo(isPublic, isDiscoverable);

  switch (visibility.kind) {
    case "private":
      return (
        <Badge
          variant="outline"
          className="border-green-300 bg-green-50 text-green-900 dark:border-green-700 dark:bg-green-950/40 dark:text-green-200"
        >
          <LockIcon />
          {t("common:visibility.private")}
        </Badge>
      );
    case "discoverable":
      return (
        <Badge
          variant="outline"
          className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <GlobeIcon />
          {t("common:visibility.discoverable")}
        </Badge>
      );
    case "unlisted":
      return (
        <Badge variant="outline">
          <LinkIcon />
          {t("home:visibility.unlisted")}
        </Badge>
      );
  }
}
