/*
 * (C) 2026. - Rafael Urben
 */
import type { RoomDto } from "@/api/generated/openapi";

export default interface RoomUpdateRequestDto {
  title: RoomDto["title"];
  isPublic: RoomDto["isPublic"];
  isDiscoverable: RoomDto["isDiscoverable"];
}
