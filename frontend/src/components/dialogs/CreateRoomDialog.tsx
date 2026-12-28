/*
 * (C) 2026. - Rafael Urben
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shadcn/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/components/ui/dialog";
import { Label } from "@/shadcn/components/ui/label";
import { Input } from "@/shadcn/components/ui/input";
import VisibilityControls from "@/components/permissions/VisibilityControls.tsx";
import type { VisibilityState } from "@/service/permissionUtils.ts";
import { useRoomsApi } from "@/api/useAuthenticatedApiClient.ts";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { extractRestError } from "@/i18n/errorTranslation.ts";
import { useMainStore } from "@/zustand/mainStore.ts";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shadcn/components/ui/select.tsx";

interface CreateRoomDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const DEFAULT_VISIBILITY: VisibilityState = {
  isPublic: true,
  isDiscoverable: false,
};

export function CreateRoomDialog({
  open,
  onOpenChange,
}: Readonly<CreateRoomDialogProps>) {
  const { t } = useTranslation(["home", "common"]);
  const NO_PIECE_VALUE = "__none__";
  const navigate = useNavigate();
  const roomsApi = useRoomsApi();
  const piecesById = useMainStore((state) => state.pieces);
  const pieces = useMemo(() => Object.values(piecesById), [piecesById]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [roomTitle, setRoomTitle] = useState("");
  const [selectedPieceId, setSelectedPieceId] = useState(NO_PIECE_VALUE);
  const [visibility, setVisibility] =
    useState<VisibilityState>(DEFAULT_VISIBILITY);

  const resetDialog = () => {
    setRoomTitle("");
    setSelectedPieceId(NO_PIECE_VALUE);
    setVisibility(DEFAULT_VISIBILITY);
  };

  const handleCreateRoom = async () => {
    if (!roomTitle.trim()) return;

    setIsSubmitting(true);
    try {
      const newRoom = await roomsApi.createRoom({
        roomCreateRequestDto: {
          title: roomTitle.trim(),
          pieceId:
            selectedPieceId === NO_PIECE_VALUE ? undefined : selectedPieceId,
          isPublic: visibility.isPublic,
          isDiscoverable: visibility.isDiscoverable,
        },
      });
      onOpenChange(false);
      resetDialog();
      void navigate(`/rooms/${newRoom.id}`);
      toast.success(t("home:dialogs.createRoom.success"));
    } catch (error) {
      console.error("Failed to create room:", error);
      toast.error(
        await extractRestError(error, "home:dialogs.createRoom.error"),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    onOpenChange(false);
    resetDialog();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("home:dialogs.createRoom.title")}</DialogTitle>
        </DialogHeader>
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
                if (e.key === "Enter" && !isSubmitting) {
                  void handleCreateRoom();
                }
              }}
              disabled={isSubmitting}
              placeholder={t("home:dialogs.roomFields.titlePlaceholder")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="room-piece">
              {t("home:dialogs.roomFields.pieceLabel")}
            </Label>
            <Select
              value={selectedPieceId}
              onValueChange={setSelectedPieceId}
              disabled={isSubmitting}
            >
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
          <VisibilityControls
            idPrefix="create-room"
            resourceLabel="room"
            isPublic={visibility.isPublic}
            isDiscoverable={visibility.isDiscoverable}
            editable={true}
            disabled={isSubmitting}
            onChange={setVisibility}
          />
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={handleCancel}
            disabled={isSubmitting}
          >
            {t("common:actions.cancel")}
          </Button>
          <Button
            onClick={() => {
              void handleCreateRoom();
            }}
            disabled={isSubmitting || !roomTitle.trim()}
          >
            {isSubmitting
              ? t("common:actions.creating")
              : t("common:actions.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
