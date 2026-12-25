/*
 * (C) 2026. - Rafael Urben
 */
import { type PermissionDto, PermissionType } from "@/api/generated/openapi";
import type { PermissionEventDto } from "@/interfaces/async/EventDto.ts";

export interface VisibilityState {
  isPublic: boolean;
  isDiscoverable: boolean;
}

export function getCurrentUserPermission(
  permissions: PermissionDto[],
  currentUserId?: string,
): PermissionDto | undefined {
  if (!currentUserId) {
    return undefined;
  }
  return permissions.find((permission) => permission.user.id === currentUserId);
}

export function isOwnerPermission(permissionType?: PermissionType): boolean {
  return permissionType === PermissionType.Owner;
}

export function canEditWithPermission(
  permissionType?: PermissionType,
): boolean {
  return (
    permissionType === PermissionType.Owner ||
    permissionType === PermissionType.Editor
  );
}

export function applyPermissionEvent(
  permissions: PermissionDto[],
  event: PermissionEventDto,
): PermissionDto[] {
  switch (event.type) {
    case "permission-added":
      return [
        ...permissions,
        {
          user: event.payload.user,
          permissionType: event.payload.permissionType,
        },
      ];
    case "permission-updated":
      return permissions.map((permission) =>
        permission.user.id === event.payload.userId
          ? {
              ...permission,
              permissionType: event.payload.permissionType,
            }
          : permission,
      );
    case "permission-removed":
      return permissions.filter(
        (permission) => permission.user.id !== event.payload.userId,
      );
  }
}

export function computeNextVisibility(
  current: VisibilityState,
  change: Partial<VisibilityState>,
): VisibilityState {
  const nextIsPublic = change.isPublic ?? current.isPublic;
  if (!nextIsPublic) {
    return {
      isPublic: false,
      isDiscoverable: false,
    };
  }
  return {
    isPublic: true,
    isDiscoverable: change.isDiscoverable ?? current.isDiscoverable,
  };
}
