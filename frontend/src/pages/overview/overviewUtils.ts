/*
 * (C) 2026. - Rafael Urben
 */
import { PermissionType } from "@/api/generated/openapi";

export type RoleFilter = PermissionType | "ALL";

export type VisibilityKind = "private" | "unlisted" | "discoverable";

export interface VisibilityInfo {
  kind: VisibilityKind;
  label: string;
}

export interface AccessPartitionable {
  title: string;
  isPublic: boolean;
  isDiscoverable: boolean;
  userPermissionType?: PermissionType;
}

export interface AccessPartition<T> {
  directAccess: T[];
  publicDiscoverable: T[];
}

export function partitionByAccess<T extends AccessPartitionable>(
  items: T[],
): AccessPartition<T> {
  const sorted = items.toSorted((a, b) => a.title.localeCompare(b.title));
  const directAccess: T[] = [];
  const publicDiscoverable: T[] = [];

  for (const item of sorted) {
    if (item.userPermissionType != null) {
      directAccess.push(item);
    } else if (item.isPublic && item.isDiscoverable) {
      publicDiscoverable.push(item);
    }
  }

  return { directAccess, publicDiscoverable };
}

export function filterByRole<T extends { userPermissionType?: PermissionType }>(
  items: T[],
  roleFilter: RoleFilter,
): T[] {
  if (roleFilter === "ALL") {
    return items;
  }
  return items.filter((item) => item.userPermissionType === roleFilter);
}

export function matchesSearch(
  values: (string | null | undefined)[],
  searchTerm: string,
): boolean {
  const normalized = searchTerm.trim().toLowerCase();
  if (!normalized) {
    return true;
  }
  return values.some(
    (value) => value?.toLowerCase().includes(normalized) ?? false,
  );
}

export function getPermissionLabel(permissionType: PermissionType): string {
  switch (permissionType) {
    case PermissionType.Owner:
      return "Owner";
    case PermissionType.Editor:
      return "Editor";
    case PermissionType.Reader:
      return "Reader";
  }
}

export function getVisibilityInfo(
  isPublic: boolean,
  isDiscoverable: boolean,
): VisibilityInfo {
  if (!isPublic) {
    return { kind: "private", label: "Private" };
  }
  if (isDiscoverable) {
    return { kind: "discoverable", label: "Discoverable" };
  }
  return { kind: "unlisted", label: "Unlisted" };
}
