/*
 * (C) 2026. - Rafael Urben
 */
import { create } from "zustand";
import type {
  PieceMetadataDto,
  RoomMetadataDto,
  UserDto,
} from "@/api/generated/openapi";
import type {
  GeneralEventDto,
  UserPermissionEventDto,
} from "@/interfaces/async/EventDto.ts";

function omitKey<T>(
  record: Record<string, T>,
  keyToOmit: string,
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(record).filter(([key]) => key !== keyToOmit),
  );
}

function mergePieceMetadata(
  existing: PieceMetadataDto | undefined,
  incoming: PieceMetadataDto,
): PieceMetadataDto {
  return {
    ...existing,
    ...incoming,
    userPermissionType:
      incoming.userPermissionType ?? existing?.userPermissionType,
  };
}

function mergeRoomMetadata(
  existing: RoomMetadataDto | undefined,
  incoming: RoomMetadataDto,
): RoomMetadataDto {
  return {
    ...existing,
    ...incoming,
    userPermissionType:
      incoming.userPermissionType ?? existing?.userPermissionType,
  };
}

export type ActiveViewerMode = "none" | "readonly" | "control";

export type SheetDisplayMode = "full" | "stacked" | "alternating";

const VALID_SHEET_DISPLAY_MODES = new Set<string>([
  "full",
  "stacked",
  "alternating",
]);

function isSheetDisplayMode(value: unknown): value is SheetDisplayMode {
  return typeof value === "string" && VALID_SHEET_DISPLAY_MODES.has(value);
}

export interface MainStoreState {
  connected: boolean | null;
  audioContextReady: boolean;
  showMetronome: boolean;
  showTimeline: boolean;
  sectionHighlightingEnabled: boolean;
  sheetDisplayMode: SheetDisplayMode;
  countIn: boolean;
  shortcutGuideOpen: boolean;
  activeViewerMode: ActiveViewerMode;
  rooms: Record<string, RoomMetadataDto>;
  pieces: Record<string, PieceMetadataDto>;
  roomsLoaded: boolean;
  piecesLoaded: boolean;
  currentUser: UserDto | null;

  setConnected: (value: boolean) => void;
  setAudioContextReady: (value: boolean) => void;
  setShowMetronome: (value: boolean) => void;
  setShowTimeline: (value: boolean) => void;
  setSectionHighlightingEnabled: (value: boolean) => void;
  setSheetDisplayMode: (mode: SheetDisplayMode) => void;
  setCountIn: (value: boolean) => void;
  setShortcutGuideOpen: (open: boolean) => void;
  toggleShortcutGuide: () => void;
  setActiveViewerMode: (mode: ActiveViewerMode) => void;
  setCurrentUser: (user: UserDto) => void;

  setRooms: (rooms: RoomMetadataDto[]) => void;
  setPieces: (pieces: PieceMetadataDto[]) => void;
  markRoomsLoaded: () => void;
  markPiecesLoaded: () => void;

  addRoom: (room: RoomMetadataDto) => void;
  removeRoom: (roomId: string) => void;
  addPiece: (piece: PieceMetadataDto) => void;
  removePiece: (pieceId: string) => void;

  applyGeneralEvent: (
    event: GeneralEventDto,
    source?: "general" | "user",
  ) => void;
  applyUserPermissionEvent: (event: UserPermissionEventDto) => void;
}

export const DISPLAY_OPTIONS_STORAGE_KEY =
  "sheetmusic-learner.player-display-options";

export interface PlayerDisplayOptions {
  showMetronome: boolean;
  showTimeline: boolean;
  sectionHighlightingEnabled: boolean;
  sheetDisplayMode: SheetDisplayMode;
}

const DEFAULT_DISPLAY_OPTIONS: PlayerDisplayOptions = {
  showMetronome: false,
  showTimeline: false,
  sectionHighlightingEnabled: true,
  sheetDisplayMode: "stacked",
};

export function loadDisplayOptions(): PlayerDisplayOptions {
  try {
    const raw = globalThis.localStorage.getItem(DISPLAY_OPTIONS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_DISPLAY_OPTIONS };
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return { ...DEFAULT_DISPLAY_OPTIONS };
    }
    const record = parsed as Record<string, unknown>;
    return {
      showMetronome:
        typeof record.showMetronome === "boolean"
          ? record.showMetronome
          : DEFAULT_DISPLAY_OPTIONS.showMetronome,
      showTimeline:
        typeof record.showTimeline === "boolean"
          ? record.showTimeline
          : DEFAULT_DISPLAY_OPTIONS.showTimeline,
      sectionHighlightingEnabled:
        typeof record.sectionHighlightingEnabled === "boolean"
          ? record.sectionHighlightingEnabled
          : DEFAULT_DISPLAY_OPTIONS.sectionHighlightingEnabled,
      sheetDisplayMode: isSheetDisplayMode(record.sheetDisplayMode)
        ? record.sheetDisplayMode
        : DEFAULT_DISPLAY_OPTIONS.sheetDisplayMode,
    };
  } catch {
    return { ...DEFAULT_DISPLAY_OPTIONS };
  }
}

function saveDisplayOptions(options: PlayerDisplayOptions): void {
  try {
    globalThis.localStorage.setItem(
      DISPLAY_OPTIONS_STORAGE_KEY,
      JSON.stringify(options),
    );
  } catch {
    // Ignore storage access errors (e.g. private mode or quota exceeded)
  }
}

const initialDisplayOptions = loadDisplayOptions();

export const useMainStore = create<MainStoreState>((set) => ({
  rooms: {},
  pieces: {},
  roomsLoaded: false,
  piecesLoaded: false,
  connected: null,
  audioContextReady: false,
  showMetronome: initialDisplayOptions.showMetronome,
  showTimeline: initialDisplayOptions.showTimeline,
  sectionHighlightingEnabled: initialDisplayOptions.sectionHighlightingEnabled,
  sheetDisplayMode: initialDisplayOptions.sheetDisplayMode,
  countIn: true,
  shortcutGuideOpen: false,
  activeViewerMode: "none",
  currentUser: null,
  setConnected: (value) => {
    set({ connected: value });
  },
  setAudioContextReady: (value) => {
    set({ audioContextReady: value });
  },
  setShowMetronome: (value) => {
    set((state) => {
      const next: PlayerDisplayOptions = {
        showMetronome: value,
        showTimeline: state.showTimeline,
        sectionHighlightingEnabled: state.sectionHighlightingEnabled,
        sheetDisplayMode: state.sheetDisplayMode,
      };
      saveDisplayOptions(next);
      return { showMetronome: value };
    });
  },
  setShowTimeline: (value) => {
    set((state) => {
      const next: PlayerDisplayOptions = {
        showMetronome: state.showMetronome,
        showTimeline: value,
        sectionHighlightingEnabled: state.sectionHighlightingEnabled,
        sheetDisplayMode: state.sheetDisplayMode,
      };
      saveDisplayOptions(next);
      return { showTimeline: value };
    });
  },
  setSectionHighlightingEnabled: (value) => {
    set((state) => {
      const next: PlayerDisplayOptions = {
        showMetronome: state.showMetronome,
        showTimeline: state.showTimeline,
        sectionHighlightingEnabled: value,
        sheetDisplayMode: state.sheetDisplayMode,
      };
      saveDisplayOptions(next);
      return { sectionHighlightingEnabled: value };
    });
  },
  setSheetDisplayMode: (mode) => {
    set((state) => {
      const next: PlayerDisplayOptions = {
        showMetronome: state.showMetronome,
        showTimeline: state.showTimeline,
        sectionHighlightingEnabled: state.sectionHighlightingEnabled,
        sheetDisplayMode: mode,
      };
      saveDisplayOptions(next);
      return { sheetDisplayMode: mode };
    });
  },
  setCountIn: (value) => {
    set({ countIn: value });
  },
  setShortcutGuideOpen: (open) => {
    set({ shortcutGuideOpen: open });
  },
  toggleShortcutGuide: () => {
    set((state) => ({ shortcutGuideOpen: !state.shortcutGuideOpen }));
  },
  setActiveViewerMode: (mode) => {
    set({ activeViewerMode: mode });
  },
  setCurrentUser: (user) => {
    set({ currentUser: user });
  },
  setRooms: (rooms: RoomMetadataDto[]) => {
    const roomsById: Record<string, RoomMetadataDto> = {};
    for (const room of rooms) {
      roomsById[room.id] = {
        ...room,
        userPermissionType: room.userPermissionType ?? undefined,
      };
    }
    set({ rooms: roomsById, roomsLoaded: true });
  },
  setPieces: (pieces: PieceMetadataDto[]) => {
    const piecesById: Record<string, PieceMetadataDto> = {};
    for (const piece of pieces) {
      piecesById[piece.id] = {
        ...piece,
        userPermissionType: piece.userPermissionType ?? undefined,
      };
    }
    set({ pieces: piecesById, piecesLoaded: true });
  },
  markRoomsLoaded: () => {
    set({ roomsLoaded: true });
  },
  markPiecesLoaded: () => {
    set({ piecesLoaded: true });
  },
  addRoom: (room: RoomMetadataDto) => {
    set((state) => ({
      rooms: {
        ...state.rooms,
        [room.id]: mergeRoomMetadata(state.rooms[room.id], room),
      },
    }));
  },
  removeRoom: (roomId: string) => {
    set((state) => ({
      rooms: omitKey(state.rooms, roomId),
    }));
  },
  addPiece: (piece: PieceMetadataDto) => {
    set((state) => ({
      pieces: {
        ...state.pieces,
        [piece.id]: mergePieceMetadata(state.pieces[piece.id], piece),
      },
    }));
  },
  removePiece: (pieceId: string) => {
    set((state) => ({
      pieces: omitKey(state.pieces, pieceId),
    }));
  },
  applyGeneralEvent: (event, source = "general") => {
    switch (event.type) {
      case "piece-now-available":
      case "piece-metadata-updated":
        set((state) => ({
          pieces: {
            ...state.pieces,
            [event.payload.piece.id]: mergePieceMetadata(
              state.pieces[event.payload.piece.id],
              event.payload.piece,
            ),
          },
        }));
        return;
      case "piece-now-unavailable":
        set((state) => {
          const existing = state.pieces[event.payload.pieceId] as
            PieceMetadataDto | undefined;
          if (
            source === "general" &&
            existing &&
            !existing.isDiscoverable &&
            existing.userPermissionType != null
          ) {
            return state;
          }
          return { pieces: omitKey(state.pieces, event.payload.pieceId) };
        });
        return;
      case "room-now-available":
      case "room-metadata-updated":
        set((state) => ({
          rooms: {
            ...state.rooms,
            [event.payload.room.id]: mergeRoomMetadata(
              state.rooms[event.payload.room.id],
              event.payload.room,
            ),
          },
        }));
        return;
      case "room-now-unavailable":
        set((state) => {
          const existing = state.rooms[event.payload.roomId] as
            RoomMetadataDto | undefined;
          if (
            source === "general" &&
            existing &&
            !existing.isDiscoverable &&
            existing.userPermissionType != null
          ) {
            return state;
          }
          return { rooms: omitKey(state.rooms, event.payload.roomId) };
        });
        return;
    }
  },
  applyUserPermissionEvent: (event) => {
    switch (event.type) {
      case "piece-user-permission-updated":
        set((state) => {
          const existing = state.pieces[event.payload.pieceId] as
            PieceMetadataDto | undefined;
          if (!existing) {
            return state;
          }
          return {
            pieces: {
              ...state.pieces,
              [event.payload.pieceId]: {
                ...existing,
                userPermissionType:
                  event.payload.userPermissionType ?? undefined,
              },
            },
          };
        });
        return;
      case "room-user-permission-updated":
        set((state) => {
          const existing = state.rooms[event.payload.roomId] as
            RoomMetadataDto | undefined;
          if (!existing) {
            return state;
          }
          return {
            rooms: {
              ...state.rooms,
              [event.payload.roomId]: {
                ...existing,
                userPermissionType:
                  event.payload.userPermissionType ?? undefined,
              },
            },
          };
        });
        return;
    }
  },
}));
