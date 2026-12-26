/*
 * (C) 2026. - Rafael Urben
 */
import type { PermissionType } from "@/api/generated/openapi";

export default interface RoomUserPermissionUpdatedPayload {
  roomId: string;
  userPermissionType: PermissionType | null;
}
