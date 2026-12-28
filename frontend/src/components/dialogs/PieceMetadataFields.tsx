/*
 * (C) 2026. - Rafael Urben
 */
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/shadcn/components/ui/field.tsx";
import { Input } from "@/shadcn/components/ui/input.tsx";
import {
  PIECE_METADATA_FIELDS,
  type PieceMetadataErrors,
  type PieceMetadataFieldKey,
  type PieceMetadataFormValues,
} from "@/components/dialogs/pieceMetadataValidation.ts";

interface PieceMetadataFieldsProps {
  idPrefix: string;
  values: PieceMetadataFormValues;
  errors: PieceMetadataErrors;
  touched: Partial<Record<PieceMetadataFieldKey, boolean>>;
  showAllErrors: boolean;
  disabled?: boolean;
  onChange: (key: PieceMetadataFieldKey, value: string) => void;
  onBlur: (key: PieceMetadataFieldKey) => void;
}

export function PieceMetadataFields({
  idPrefix,
  values,
  errors,
  touched,
  showAllErrors,
  disabled = false,
  onChange,
  onBlur,
}: Readonly<PieceMetadataFieldsProps>) {
  return (
    <FieldGroup className="gap-4">
      {PIECE_METADATA_FIELDS.map((field) => {
        const inputId = `${idPrefix}-${field.key}`;
        const errorMessage = errors[field.key];
        const isInvalid = Boolean(
          errorMessage && (showAllErrors || touched[field.key]),
        );

        return (
          <Field
            key={field.key}
            className="gap-1.5"
            data-invalid={isInvalid || undefined}
          >
            <FieldLabel htmlFor={inputId}>
              <span>{field.label}</span>
              {field.required ? (
                <span className="text-destructive" aria-hidden="true">
                  *
                </span>
              ) : (
                <span className="text-xs font-normal text-muted-foreground">
                  (optional)
                </span>
              )}
            </FieldLabel>
            <Input
              id={inputId}
              value={values[field.key]}
              placeholder={field.placeholder}
              required={field.required}
              aria-invalid={isInvalid || undefined}
              disabled={disabled}
              onChange={(e) => {
                onChange(field.key, e.target.value);
              }}
              onBlur={() => {
                onBlur(field.key);
              }}
            />
            {isInvalid ? <FieldError>{errorMessage}</FieldError> : null}
          </Field>
        );
      })}
    </FieldGroup>
  );
}
