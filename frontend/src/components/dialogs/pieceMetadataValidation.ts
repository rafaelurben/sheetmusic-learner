/*
 * (C) 2026. - Rafael Urben
 */

export interface PieceMetadataFormValues {
  title: string;
  composer: string;
  year: string;
  description: string;
  difficulty: string;
  bpmRange: string;
}

export type PieceMetadataFieldKey = keyof PieceMetadataFormValues;

export interface PieceMetadataFieldConfig {
  key: PieceMetadataFieldKey;
  label: string;
  required: boolean;
  placeholder?: string;
}

export const PIECE_METADATA_FIELDS: readonly PieceMetadataFieldConfig[] = [
  { key: "title", label: "Title", required: true },
  { key: "composer", label: "Composer", required: true },
  { key: "year", label: "Year", required: true },
  { key: "description", label: "Description", required: true },
  { key: "difficulty", label: "Difficulty", required: true },
  {
    key: "bpmRange",
    label: "BPM Range",
    required: false,
    placeholder: "e.g. 80-120",
  },
] as const;

export type PieceMetadataErrors = Partial<
  Record<PieceMetadataFieldKey, string>
>;

export function validatePieceMetadata(
  values: PieceMetadataFormValues,
): PieceMetadataErrors {
  const errors: PieceMetadataErrors = {};

  for (const field of PIECE_METADATA_FIELDS) {
    if (field.required && !values[field.key].trim()) {
      errors[field.key] = `${field.label} is required.`;
    }
  }

  return errors;
}

export function hasPieceMetadataErrors(errors: PieceMetadataErrors): boolean {
  return Object.keys(errors).length > 0;
}
