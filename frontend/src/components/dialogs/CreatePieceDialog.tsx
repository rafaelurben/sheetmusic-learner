/*
 * (C) 2026. - Rafael Urben
 */
import { type SubmitEvent, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Button } from "@/shadcn/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/components/ui/dialog";
import VisibilityControls from "@/components/permissions/VisibilityControls.tsx";
import { usePiecesApi } from "@/api/useAuthenticatedApiClient.ts";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { extractRestError } from "@/i18n/errorTranslation.ts";
import { PieceMetadataFields } from "@/components/dialogs/PieceMetadataFields.tsx";
import {
  hasPieceMetadataErrors,
  type PieceMetadataFieldKey,
  type PieceMetadataFormValues,
  validatePieceMetadata,
} from "@/components/dialogs/pieceMetadataValidation.ts";

interface CreatePieceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const initialValues: PieceMetadataFormValues & {
  isPublic: boolean;
  isDiscoverable: boolean;
} = {
  title: "",
  composer: "",
  year: "",
  description: "",
  difficulty: "",
  bpmRange: "",
  isPublic: false,
  isDiscoverable: false,
};

export function CreatePieceDialog({
  open,
  onOpenChange,
}: Readonly<CreatePieceDialogProps>) {
  const { t } = useTranslation(["home", "common"]);
  const navigate = useNavigate();
  const piecesApi = usePiecesApi();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [values, setValues] = useState(initialValues);
  const [touched, setTouched] = useState<
    Partial<Record<PieceMetadataFieldKey, boolean>>
  >({});
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const errors = validatePieceMetadata(values);

  const updateField = (key: PieceMetadataFieldKey, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const markFieldTouched = (key: PieceMetadataFieldKey) => {
    setTouched((current) => ({ ...current, [key]: true }));
  };

  const resetDialog = () => {
    setValues(initialValues);
    setTouched({});
    setHasSubmitted(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
    if (!nextOpen) {
      resetDialog();
    }
  };

  const handleCreatePiece = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasSubmitted(true);

    if (hasPieceMetadataErrors(errors)) return;

    setIsSubmitting(true);
    try {
      const newPiece = await piecesApi.createPiece({
        pieceCreateRequestDto: {
          title: values.title.trim(),
          composer: values.composer.trim(),
          year: values.year.trim(),
          description: values.description.trim(),
          difficulty: values.difficulty.trim(),
          bpmRange: values.bpmRange.trim() || null,
          isPublic: values.isPublic,
          isDiscoverable: values.isDiscoverable,
        },
      });

      handleOpenChange(false);
      void navigate(`/pieces/${newPiece.id}`);
      toast.success(t("home:dialogs.createPiece.success"));
    } catch (error) {
      console.error("Failed to create piece:", error);
      toast.error(
        await extractRestError(error, "home:dialogs.createPiece.error"),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    handleOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("home:dialogs.createPiece.title")}</DialogTitle>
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
        <form
          noValidate
          onSubmit={(event) => {
            void handleCreatePiece(event);
          }}
        >
          <div className="space-y-4 py-4">
            <PieceMetadataFields
              idPrefix="create-piece"
              values={values}
              errors={errors}
              touched={touched}
              showAllErrors={hasSubmitted}
              disabled={isSubmitting}
              onChange={updateField}
              onBlur={markFieldTouched}
            />
            <VisibilityControls
              idPrefix="create-piece"
              resourceLabel="piece"
              isPublic={values.isPublic}
              isDiscoverable={values.isDiscoverable}
              editable={true}
              disabled={isSubmitting}
              onChange={(next) => {
                setValues((current) => ({
                  ...current,
                  isPublic: next.isPublic,
                  isDiscoverable: next.isDiscoverable,
                }));
              }}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={handleCancel}
              disabled={isSubmitting}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? t("common:actions.creating")
                : t("common:actions.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
