/*
 * (C) 2026. - Rafael Urben
 */
import { describe, expect, it } from "vitest";
import {
  type PermissionDto,
  PermissionType,
  type UserDto,
} from "@/api/generated/openapi";
import {
  applyPermissionEvent,
  canEditWithPermission,
  computeNextVisibility,
  getCurrentUserPermission,
  isOwnerPermission,
} from "@/service/permissionUtils.ts";

const userA: UserDto = {
  id: "user-a",
  firstName: "Alice",
  lastName: "A",
  email: "alice@example.com",
};

const userB: UserDto = {
  id: "user-b",
  firstName: "Bob",
  lastName: "B",
  email: "bob@example.com",
};

describe("permissionUtils", () => {
  it("finds current user permission", () => {
    const permissions: PermissionDto[] = [
      { user: userA, permissionType: PermissionType.Owner },
    ];
    expect(
      getCurrentUserPermission(permissions, "user-a")?.permissionType,
    ).toBe(PermissionType.Owner);
    expect(getCurrentUserPermission(permissions, "user-b")).toBeUndefined();
    expect(getCurrentUserPermission(permissions, undefined)).toBeUndefined();
  });

  it("checks owner and edit permissions", () => {
    expect(isOwnerPermission(PermissionType.Owner)).toBe(true);
    expect(isOwnerPermission(PermissionType.Editor)).toBe(false);
    expect(isOwnerPermission(PermissionType.Reader)).toBe(false);
    expect(isOwnerPermission(undefined)).toBe(false);

    expect(canEditWithPermission(PermissionType.Owner)).toBe(true);
    expect(canEditWithPermission(PermissionType.Editor)).toBe(true);
    expect(canEditWithPermission(PermissionType.Reader)).toBe(false);
    expect(canEditWithPermission(undefined)).toBe(false);
  });

  it("applies permission added, updated, and removed events", () => {
    const initial: PermissionDto[] = [
      { user: userA, permissionType: PermissionType.Owner },
    ];

    const afterAdd = applyPermissionEvent(initial, {
      type: "permission-added",
      payload: { user: userB, permissionType: PermissionType.Editor },
    });
    expect(afterAdd).toHaveLength(2);
    expect(afterAdd[1]).toEqual({
      user: userB,
      permissionType: PermissionType.Editor,
    });

    const afterUpdate = applyPermissionEvent(afterAdd, {
      type: "permission-updated",
      payload: { userId: "user-b", permissionType: PermissionType.Reader },
    });
    expect(afterUpdate[1].permissionType).toBe(PermissionType.Reader);

    const afterRemove = applyPermissionEvent(afterUpdate, {
      type: "permission-removed",
      payload: { userId: "user-b" },
    });
    expect(afterRemove).toEqual(initial);
  });

  it("enforces isPublic=false clears isDiscoverable", () => {
    expect(
      computeNextVisibility(
        { isPublic: true, isDiscoverable: true },
        { isPublic: false },
      ),
    ).toEqual({ isPublic: false, isDiscoverable: false });

    expect(
      computeNextVisibility(
        { isPublic: false, isDiscoverable: false },
        { isDiscoverable: true },
      ),
    ).toEqual({ isPublic: false, isDiscoverable: false });

    expect(
      computeNextVisibility(
        { isPublic: true, isDiscoverable: false },
        { isDiscoverable: true },
      ),
    ).toEqual({ isPublic: true, isDiscoverable: true });
  });
});
