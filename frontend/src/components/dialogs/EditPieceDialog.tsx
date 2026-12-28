/*
 * (C) 2026. - Rafael Urben
 */
import { type SubmitEvent, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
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

function EditPieceDialogForm({
  piece,
  onClose,
}: Readonly<{ piece: PieceDto; onClose: () => void }>) {
  const { t } = useTranslation("common");
  const [values, setValues] = useState<PieceMetadataFormValues>(() =>
    toFormValues(piece),
  );
  const [touched, setTouched] = useState<
    Partial<Record<PieceMetadataFieldKey, boolean>>
  >({});
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const errors = validatePieceMetadata(values);

  const handleSave = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasSubmitted(true);

    if (hasPieceMetadataErrors(errors)) return;

    onClose();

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

  return (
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
        <Button type="button" variant="outline" onClick={onClose}>
          {t("actions.cancel")}
        </Button>
        <Button type="submit">{t("actions.save")}</Button>
      </DialogFooter>
    </form>
  );
}

export default function EditPieceDialog({
  open,
  onOpenChange,
  piece,
}: Readonly<EditPieceDialogProps>) {
  const { t } = useTranslation("home");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("dialogs.editPiece.title")}</DialogTitle>
          <DialogDescription>
            <Trans
              i18nKey="dialogs.requiredFieldsHint"
              ns="home"
              components={{
                asterisk: (
                  <span className="text-destructive" aria-hidden="true">
                    *
                  </span>
                ),
              }}
            />
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <EditPieceDialogForm
            piece={piece}
            onClose={() => {
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
