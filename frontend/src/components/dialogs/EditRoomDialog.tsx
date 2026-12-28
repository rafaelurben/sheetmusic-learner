/*
 * (C) 2026. - Rafael Urben
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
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

const NO_PIECE_VALUE = "__none__";

function EditRoomDialogForm({
  room,
  onClose,
}: Readonly<{ room: RoomDto; onClose: () => void }>) {
  const { t } = useTranslation(["home", "common"]);
  const piecesById = useMainStore((state) => state.pieces);
  const pieces = useMemo(() => Object.values(piecesById), [piecesById]);
  const [roomTitle, setRoomTitle] = useState(room.title);
  const [selectedPieceId, setSelectedPieceId] = useState(
    room.pieceId ?? NO_PIECE_VALUE,
  );

  const trimmedTitle = roomTitle.trim();
  const trimmedInitialTitle = room.title.trim();
  const normalizedInitialPieceId = room.pieceId ?? NO_PIECE_VALUE;

  const handleSave = () => {
    if (!trimmedTitle) return;

    // Fire-and-forget: close immediately and wait for metadata event to reflect changes.
    onClose();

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

  return (
    <>
      <div className="space-y-4 py-4">
        <div className="space-y-2">
          <Label htmlFor="room-title">
            {t("home:dialogs.roomFields.titleLabel")}
          </Label>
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
            placeholder={t("home:dialogs.roomFields.titlePlaceholder")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="room-piece">
            {t("home:dialogs.roomFields.pieceLabel")}
          </Label>
          <Select value={selectedPieceId} onValueChange={setSelectedPieceId}>
            <SelectTrigger id="room-piece">
              <SelectValue
                placeholder={t("home:dialogs.roomFields.piecePlaceholder")}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_PIECE_VALUE}>
                {t("home:roomsOverview.noPieceSelected")}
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
        <Button variant="outline" onClick={onClose}>
          {t("common:actions.cancel")}
        </Button>
        <Button onClick={handleSave} disabled={!trimmedTitle}>
          {t("common:actions.save")}
        </Button>
      </DialogFooter>
    </>
  );
}

export default function EditRoomDialog({
  open,
  onOpenChange,
  room,
}: Readonly<EditRoomDialogProps>) {
  const { t } = useTranslation("home");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.editRoom.title")}</DialogTitle>
        </DialogHeader>
        {open ? (
          <EditRoomDialogForm
            room={room}
            onClose={() => {
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
