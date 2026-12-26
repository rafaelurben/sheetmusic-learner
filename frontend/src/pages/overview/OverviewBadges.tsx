/*
 * (C) 2026. - Rafael Urben
 */
import { PermissionType } from "@/api/generated/openapi";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import {
  getPermissionLabel,
  getVisibilityInfo,
} from "@/pages/overview/overviewUtils.ts";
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
  const label = getPermissionLabel(permissionType);

  switch (permissionType) {
    case PermissionType.Owner:
      return (
        <Badge variant="default">
          <CrownIcon />
          {label}
        </Badge>
      );
    case PermissionType.Editor:
      return (
        <Badge variant="secondary">
          <PencilIcon />
          {label}
        </Badge>
      );
    case PermissionType.Reader:
      return (
        <Badge variant="outline">
          <EyeIcon />
          {label}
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
  const visibility = getVisibilityInfo(isPublic, isDiscoverable);

  switch (visibility.kind) {
    case "private":
      return (
        <Badge
          variant="outline"
          className="border-green-300 bg-green-50 text-green-900 dark:border-green-700 dark:bg-green-950/40 dark:text-green-200"
        >
          <LockIcon />
          {visibility.label}
        </Badge>
      );
    case "discoverable":
      return (
        <Badge
          variant="outline"
          className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <GlobeIcon />
          {visibility.label}
        </Badge>
      );
    case "unlisted":
      return (
        <Badge variant="outline">
          <LinkIcon />
          {visibility.label}
        </Badge>
      );
  }
}
