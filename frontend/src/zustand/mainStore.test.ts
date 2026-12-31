/*
 * (C) 2026. - Rafael Urben
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  PermissionType,
  type PieceMetadataDto,
  type RoomMetadataDto,
} from "@/api/generated/openapi";
import {
  DISPLAY_OPTIONS_STORAGE_KEY,
  loadDisplayOptions,
  useMainStore,
} from "@/zustand/mainStore.ts";

function makePiece(
  overrides: Partial<PieceMetadataDto> = {},
): PieceMetadataDto {
  return {
    id: "piece-1",
    title: "Sonata",
    composer: "Beethoven",
    year: "1801",
    description: "Piano sonata",
    difficulty: "Intermediate",
    bpmRange: "60-120",
    isPublic: true,
    isDiscoverable: true,
    ...overrides,
  };
}

function makeRoom(overrides: Partial<RoomMetadataDto> = {}): RoomMetadataDto {
  return {
    id: "room-1",
    title: "Practice Room",
    pieceId: "piece-1",
    isPublic: true,
    isDiscoverable: true,
    ...overrides,
  };
}

describe("mainStore", () => {
  beforeEach(() => {
    globalThis.localStorage.removeItem(DISPLAY_OPTIONS_STORAGE_KEY);
    useMainStore.setState({
      pieces: {},
      rooms: {},
      piecesLoaded: false,
      roomsLoaded: false,
      showMetronome: false,
      showTimeline: false,
      sectionHighlightingEnabled: true,
      sheetDisplayMode: "stacked",
    });
  });

  it("replaces stale entries on setPieces and setRooms and marks loaded", () => {
    const store = useMainStore.getState();
    store.addPiece(makePiece({ id: "stale-piece" }));
    store.addRoom(makeRoom({ id: "stale-room" }));

    store.setPieces([
      makePiece({
        id: "fresh-piece",
        userPermissionType: PermissionType.Owner,
      }),
    ]);
    store.setRooms([
      makeRoom({ id: "fresh-room", userPermissionType: PermissionType.Editor }),
    ]);

    const next = useMainStore.getState();
    expect(next.piecesLoaded).toBe(true);
    expect(next.roomsLoaded).toBe(true);
    expect(Object.keys(next.pieces)).toEqual(["fresh-piece"]);
    expect(Object.keys(next.rooms)).toEqual(["fresh-room"]);
    expect(next.pieces["fresh-piece"].userPermissionType).toBe(
      PermissionType.Owner,
    );
    expect(next.rooms["fresh-room"].userPermissionType).toBe(
      PermissionType.Editor,
    );
  });

  it("preserves existing userPermissionType when /topic/general metadata arrives with null", () => {
    const store = useMainStore.getState();
    store.setPieces([makePiece({ userPermissionType: PermissionType.Owner })]);
    store.setRooms([makeRoom({ userPermissionType: PermissionType.Reader })]);

    store.applyGeneralEvent(
      {
        type: "piece-metadata-updated",
        payload: {
          piece: makePiece({
            title: "Renamed Sonata",
            userPermissionType: null as unknown as undefined,
          }),
        },
      },
      "general",
    );
    store.applyGeneralEvent(
      {
        type: "room-metadata-updated",
        payload: {
          room: makeRoom({
            title: "Renamed Room",
            userPermissionType: null as unknown as undefined,
          }),
        },
      },
      "general",
    );

    expect(useMainStore.getState().pieces["piece-1"].title).toBe(
      "Renamed Sonata",
    );
    expect(useMainStore.getState().pieces["piece-1"].userPermissionType).toBe(
      PermissionType.Owner,
    );
    expect(useMainStore.getState().rooms["room-1"].title).toBe("Renamed Room");
    expect(useMainStore.getState().rooms["room-1"].userPermissionType).toBe(
      PermissionType.Reader,
    );
  });

  it("handles both arrival orders for discoverable creation", () => {
    const store = useMainStore.getState();

    // General arrives first, user queue second
    store.applyGeneralEvent(
      {
        type: "piece-now-available",
        payload: {
          piece: makePiece({
            id: "piece-a",
            userPermissionType: null as unknown as undefined,
          }),
        },
      },
      "general",
    );
    store.applyGeneralEvent(
      {
        type: "piece-now-available",
        payload: {
          piece: makePiece({
            id: "piece-a",
            userPermissionType: PermissionType.Owner,
          }),
        },
      },
      "user",
    );

    // User queue arrives first, general second
    store.applyGeneralEvent(
      {
        type: "room-now-available",
        payload: {
          room: makeRoom({
            id: "room-b",
            userPermissionType: PermissionType.Owner,
          }),
        },
      },
      "user",
    );
    store.applyGeneralEvent(
      {
        type: "room-now-available",
        payload: {
          room: makeRoom({
            id: "room-b",
            userPermissionType: null as unknown as undefined,
          }),
        },
      },
      "general",
    );

    expect(useMainStore.getState().pieces["piece-a"].userPermissionType).toBe(
      PermissionType.Owner,
    );
    expect(useMainStore.getState().rooms["room-b"].userPermissionType).toBe(
      PermissionType.Owner,
    );
  });

  it("guards against cross-channel race when downgrading discoverable to non-discoverable", () => {
    const store = useMainStore.getState();
    store.setPieces([
      makePiece({
        isDiscoverable: true,
        userPermissionType: PermissionType.Owner,
      }),
    ]);
    store.setRooms([
      makeRoom({
        isDiscoverable: true,
        userPermissionType: PermissionType.Editor,
      }),
    ]);

    // User queue arrives first with isDiscoverable: false + user role
    store.applyGeneralEvent(
      {
        type: "piece-now-available",
        payload: {
          piece: makePiece({
            isDiscoverable: false,
            userPermissionType: PermissionType.Owner,
          }),
        },
      },
      "user",
    );
    store.applyGeneralEvent(
      {
        type: "room-now-available",
        payload: {
          room: makeRoom({
            isDiscoverable: false,
            userPermissionType: PermissionType.Editor,
          }),
        },
      },
      "user",
    );

    // Delayed /topic/general now-unavailable arrives after
    store.applyGeneralEvent(
      { type: "piece-now-unavailable", payload: { pieceId: "piece-1" } },
      "general",
    );
    store.applyGeneralEvent(
      { type: "room-now-unavailable", payload: { roomId: "room-1" } },
      "general",
    );

    expect(useMainStore.getState().pieces["piece-1"]).toBeDefined();
    expect(useMainStore.getState().pieces["piece-1"].userPermissionType).toBe(
      PermissionType.Owner,
    );
    expect(useMainStore.getState().rooms["room-1"]).toBeDefined();
    expect(useMainStore.getState().rooms["room-1"].userPermissionType).toBe(
      PermissionType.Editor,
    );

    // Explicit user-queue unavailable always removes
    store.applyGeneralEvent(
      { type: "piece-now-unavailable", payload: { pieceId: "piece-1" } },
      "user",
    );
    store.applyGeneralEvent(
      { type: "room-now-unavailable", payload: { roomId: "room-1" } },
      "user",
    );

    expect(useMainStore.getState().pieces["piece-1"]).toBeUndefined();
    expect(useMainStore.getState().rooms["room-1"]).toBeUndefined();
  });

  it("removes discoverable items on /topic/general now-unavailable", () => {
    const store = useMainStore.getState();
    store.setPieces([
      makePiece({
        isDiscoverable: true,
        userPermissionType: PermissionType.Owner,
      }),
    ]);

    store.applyGeneralEvent(
      { type: "piece-now-unavailable", payload: { pieceId: "piece-1" } },
      "general",
    );

    expect(useMainStore.getState().pieces["piece-1"]).toBeUndefined();
  });

  it("updates and clears userPermissionType via applyUserPermissionEvent", () => {
    const store = useMainStore.getState();
    store.setPieces([makePiece({ userPermissionType: PermissionType.Reader })]);
    store.setRooms([makeRoom({ userPermissionType: PermissionType.Reader })]);

    store.applyUserPermissionEvent({
      type: "piece-user-permission-updated",
      payload: {
        pieceId: "piece-1",
        userPermissionType: PermissionType.Editor,
      },
    });
    store.applyUserPermissionEvent({
      type: "room-user-permission-updated",
      payload: { roomId: "room-1", userPermissionType: PermissionType.Owner },
    });

    expect(useMainStore.getState().pieces["piece-1"].userPermissionType).toBe(
      PermissionType.Editor,
    );
    expect(useMainStore.getState().rooms["room-1"].userPermissionType).toBe(
      PermissionType.Owner,
    );

    store.applyUserPermissionEvent({
      type: "piece-user-permission-updated",
      payload: { pieceId: "piece-1", userPermissionType: null },
    });
    store.applyUserPermissionEvent({
      type: "room-user-permission-updated",
      payload: { roomId: "room-1", userPermissionType: null },
    });

    expect(
      useMainStore.getState().pieces["piece-1"].userPermissionType,
    ).toBeUndefined();
    expect(
      useMainStore.getState().rooms["room-1"].userPermissionType,
    ).toBeUndefined();
  });

  it("persists player display options to localStorage and loads them back", () => {
    const store = useMainStore.getState();
    store.setShowMetronome(true);
    store.setShowTimeline(true);
    store.setSectionHighlightingEnabled(false);
    store.setSheetDisplayMode("alternating");

    const raw = globalThis.localStorage.getItem(DISPLAY_OPTIONS_STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(loadDisplayOptions()).toEqual({
      showMetronome: true,
      showTimeline: true,
      sectionHighlightingEnabled: false,
      sheetDisplayMode: "alternating",
    });
  });

  it("falls back to defaults when stored display options are missing or invalid", () => {
    expect(loadDisplayOptions()).toEqual({
      showMetronome: false,
      showTimeline: false,
      sectionHighlightingEnabled: true,
      sheetDisplayMode: "stacked",
    });

    globalThis.localStorage.setItem(DISPLAY_OPTIONS_STORAGE_KEY, "not-json");
    expect(loadDisplayOptions()).toEqual({
      showMetronome: false,
      showTimeline: false,
      sectionHighlightingEnabled: true,
      sheetDisplayMode: "stacked",
    });

    globalThis.localStorage.setItem(
      DISPLAY_OPTIONS_STORAGE_KEY,
      JSON.stringify({
        showMetronome: true,
        showTimeline: "invalid",
        sheetDisplayMode: "unknown-mode",
      }),
    );
    expect(loadDisplayOptions()).toEqual({
      showMetronome: true,
      showTimeline: false,
      sectionHighlightingEnabled: true,
      sheetDisplayMode: "stacked",
    });
  });
});
