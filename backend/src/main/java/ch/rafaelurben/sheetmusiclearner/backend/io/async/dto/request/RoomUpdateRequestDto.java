/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request;

public record RoomUpdateRequestDto(String title, Boolean isPublic, Boolean isDiscoverable) {}
