/*
 * (C) 2026. - Rafael Urben
 */
import type { PermissionType, UserDto } from "@/api/generated/openapi";

export default interface PermissionAddedPayload {
  user: UserDto;
  permissionType: PermissionType;
}
