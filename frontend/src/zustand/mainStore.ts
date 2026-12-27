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

export interface MainStoreState {
  connected: boolean | null;
  audioContextReady: boolean;
  showMetronome: boolean;
  showTimeline: boolean;
  sectionHighlightingEnabled: boolean;
  countIn: boolean;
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
  setCountIn: (value: boolean) => void;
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

export const useMainStore = create<MainStoreState>((set) => ({
  rooms: {},
  pieces: {},
  roomsLoaded: false,
  piecesLoaded: false,
  connected: null,
  audioContextReady: false,
  showMetronome: false,
  showTimeline: false,
  sectionHighlightingEnabled: true,
  countIn: true,
  currentUser: null,
  setConnected: (value) => {
    set({ connected: value });
  },
  setAudioContextReady: (value) => {
    set({ audioContextReady: value });
  },
  setShowMetronome: (value) => {
    set({ showMetronome: value });
  },
  setShowTimeline: (value) => {
    set({ showTimeline: value });
  },
  setSectionHighlightingEnabled: (value) => {
    set({ sectionHighlightingEnabled: value });
  },
  setCountIn: (value) => {
    set({ countIn: value });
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
    set((state) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { [roomId]: _, ...remainingRooms } = state.rooms;
      return { rooms: remainingRooms };
    });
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
    set((state) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { [pieceId]: _, ...remainingPieces } = state.pieces;
      return { pieces: remainingPieces };
    });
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
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { [event.payload.pieceId]: _, ...remainingPieces } =
            state.pieces;
          return { pieces: remainingPieces };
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
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { [event.payload.roomId]: _, ...remainingRooms } = state.rooms;
          return { rooms: remainingRooms };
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
