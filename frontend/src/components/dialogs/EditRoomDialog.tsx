/*
 * (C) 2026. - Rafael Urben
 */
import { useEffect, useMemo, useState } from "react";
import type { RoomDto } from "@/api/generated/openapi";
import { Button } from "@/shadcn/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/components/ui/dialog.tsx";
import { Label } from "@/shadcn/components/ui/label.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import { useMainStore } from "@/zustand/mainStore.ts";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shadcn/components/ui/select.tsx";

interface EditRoomDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  room: RoomDto;
}

export default function EditRoomDialog({
  open,
  onOpenChange,
  room,
}: Readonly<EditRoomDialogProps>) {
  const NO_PIECE_VALUE = "__none__";
  const piecesById = useMainStore((state) => state.pieces);
  const pieces = useMemo(() => Object.values(piecesById), [piecesById]);
  const [roomTitle, setRoomTitle] = useState(room.title);
  const [selectedPieceId, setSelectedPieceId] = useState(
    room.pieceId ?? NO_PIECE_VALUE,
  );

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRoomTitle(room.title);
      setSelectedPieceId(room.pieceId ?? NO_PIECE_VALUE);
    }
  }, [open, room.title, room.pieceId]);

  const trimmedTitle = roomTitle.trim();
  const trimmedInitialTitle = room.title.trim();
  const normalizedInitialPieceId = room.pieceId ?? NO_PIECE_VALUE;

  const handleSave = () => {
    if (!trimmedTitle) return;

    // Fire-and-forget: close immediately and wait for metadata event to reflect changes.
    onOpenChange(false);

    if (trimmedTitle !== trimmedInitialTitle) {
      stompPublishingService.roomUpdate(room.id, {
        title: trimmedTitle,
        isPublic: room.isPublic,
        isDiscoverable: room.isDiscoverable,
      });
    }

    if (
      selectedPieceId !== NO_PIECE_VALUE &&
      selectedPieceId !== normalizedInitialPieceId
    ) {
      stompPublishingService.roomChangePiece(room.id, {
        pieceId: selectedPieceId,
      });
    }
  };

  const handleCancel = () => {
    onOpenChange(false);
    setRoomTitle(room.title);
    setSelectedPieceId(room.pieceId ?? NO_PIECE_VALUE);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Room</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="room-title">Title</Label>
            <Input
              id="room-title"
              value={roomTitle}
              onChange={(e) => {
                setRoomTitle(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleSave();
                }
              }}
              placeholder="Enter room title..."
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="room-piece">Piece</Label>
            <Select value={selectedPieceId} onValueChange={setSelectedPieceId}>
              <SelectTrigger id="room-piece">
                <SelectValue placeholder="Select a piece" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_PIECE_VALUE}>
                  No piece selected
                </SelectItem>
                {pieces.map((piece) => (
                  <SelectItem key={piece.id} value={piece.id}>
                    {piece.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={handleCancel}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!trimmedTitle}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
