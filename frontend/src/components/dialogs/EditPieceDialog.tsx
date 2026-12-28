/*
 * (C) 2026. - Rafael Urben
 */
import { type SubmitEvent, useEffect, useState } from "react";
import { Button } from "@/shadcn/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/components/ui/dialog.tsx";
import { stompPublishingService } from "@/service/stompPublishingService.ts";
import type { PieceDto } from "@/api/generated/openapi";
import { PieceMetadataFields } from "@/components/dialogs/PieceMetadataFields.tsx";
import {
  hasPieceMetadataErrors,
  type PieceMetadataFieldKey,
  type PieceMetadataFormValues,
  validatePieceMetadata,
} from "@/components/dialogs/pieceMetadataValidation.ts";

interface EditPieceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  piece: PieceDto;
}

function toFormValues(piece: PieceDto): PieceMetadataFormValues {
  return {
    title: piece.title,
    composer: piece.composer,
    year: piece.year,
    description: piece.description,
    difficulty: piece.difficulty,
    bpmRange: piece.bpmRange ?? "",
  };
}

export default function EditPieceDialog({
  open,
  onOpenChange,
  piece,
}: Readonly<EditPieceDialogProps>) {
  const [values, setValues] = useState<PieceMetadataFormValues>(() =>
    toFormValues(piece),
  );
  const [touched, setTouched] = useState<
    Partial<Record<PieceMetadataFieldKey, boolean>>
  >({});
  const [hasSubmitted, setHasSubmitted] = useState(false);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setValues(toFormValues(piece));
      setTouched({});
      setHasSubmitted(false);
    }
  }, [open, piece]);

  const errors = validatePieceMetadata(values);

  const handleSave = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasSubmitted(true);

    if (hasPieceMetadataErrors(errors)) return;

    onOpenChange(false);

    stompPublishingService.pieceUpdate(piece.id, {
      title: values.title.trim(),
      composer: values.composer.trim(),
      year: values.year.trim(),
      description: values.description.trim(),
      difficulty: values.difficulty.trim(),
      bpmRange: values.bpmRange.trim() || null,
      isPublic: piece.isPublic,
      isDiscoverable: piece.isDiscoverable,
    });
  };

  const handleCancel = () => {
    onOpenChange(false);
    setValues(toFormValues(piece));
    setTouched({});
    setHasSubmitted(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Piece</DialogTitle>
          <DialogDescription>
            Fields marked with{" "}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>{" "}
            are required.
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={handleSave}>
          <div className="py-4">
            <PieceMetadataFields
              idPrefix="edit-piece"
              values={values}
              errors={errors}
              touched={touched}
              showAllErrors={hasSubmitted}
              onChange={(key, value) => {
                setValues((current) => ({ ...current, [key]: value }));
              }}
              onBlur={(key) => {
                setTouched((current) => ({ ...current, [key]: true }));
              }}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleCancel}>
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
