/*
 * (C) 2026. - Rafael Urben
 */
import { type ChangeEvent, type SubmitEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { UploadIcon } from "lucide-react";
import { toast } from "sonner";
import { usePiecesApi } from "@/api/useAuthenticatedApiClient.ts";
import { extractRestError } from "@/i18n/errorTranslation.ts";
import { MAX_PIECE_IMPORT_SIZE_BYTES } from "@/service/pieceTransferUtils.ts";
import { Button } from "@/shadcn/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/components/ui/dialog";
import { Input } from "@/shadcn/components/ui/input";
import { Label } from "@/shadcn/components/ui/label";

interface ImportPieceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${String(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ImportPieceDialog({
  open,
  onOpenChange,
}: Readonly<ImportPieceDialogProps>) {
  const { t } = useTranslation(["home", "common"]);
  const navigate = useNavigate();
  const piecesApi = usePiecesApi();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetDialog = () => {
    setSelectedFile(null);
    setValidationError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (isSubmitting) return;
    onOpenChange(nextOpen);
    if (!nextOpen) {
      resetDialog();
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setValidationError(null);

    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!file.name.toLowerCase().endsWith(".zip")) {
      setSelectedFile(null);
      setValidationError(t("home:dialogs.importPiece.invalidFileType"));
      return;
    }

    if (file.size > MAX_PIECE_IMPORT_SIZE_BYTES) {
      setSelectedFile(null);
      setValidationError(t("home:dialogs.importPiece.fileTooLarge"));
      return;
    }

    setSelectedFile(file);
  };

  const handleImport = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedFile) {
      setValidationError(t("home:dialogs.importPiece.fileRequired"));
      return;
    }

    setIsSubmitting(true);
    try {
      const importedPiece = await piecesApi.importPiece({ file: selectedFile });
      onOpenChange(false);
      resetDialog();
      toast.success(t("home:dialogs.importPiece.success"));
      void navigate(`/pieces/${importedPiece.id}`);
    } catch (error) {
      console.error("Failed to import piece:", error);
      toast.error(
        await extractRestError(error, "home:dialogs.importPiece.error"),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("home:dialogs.importPiece.title")}</DialogTitle>
          <DialogDescription>
            {t("home:dialogs.importPiece.description")}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(event) => {
            void handleImport(event);
          }}
        >
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="import-piece-file">
                {t("home:dialogs.importPiece.fileLabel")}
              </Label>
              <Input
                ref={fileInputRef}
                id="import-piece-file"
                type="file"
                accept=".zip,application/zip"
                disabled={isSubmitting}
                onChange={handleFileChange}
              />
              {selectedFile ? (
                <p className="text-xs text-muted-foreground">
                  {t("home:dialogs.importPiece.selectedFile", {
                    name: selectedFile.name,
                    size: formatFileSize(selectedFile.size),
                  })}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {t("home:dialogs.importPiece.selectFileHint")}
                </p>
              )}
              {validationError ? (
                <p className="text-sm text-destructive" role="alert">
                  {validationError}
                </p>
              ) : null}
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                handleOpenChange(false);
              }}
              disabled={isSubmitting}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting || !selectedFile}>
              <UploadIcon className="size-4" />
              {isSubmitting
                ? t("home:dialogs.importPiece.submitting")
                : t("home:dialogs.importPiece.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
