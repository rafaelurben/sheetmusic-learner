/*
 * (C) 2026. - Rafael Urben
 */

export const MAX_PIECE_IMPORT_SIZE_BYTES = 50 * 1024 * 1024;

export function sanitizeDownloadFilename(title: string): string {
  const normalized = title
    .normalize("NFKD")
    .replaceAll(/[\u0300-\u036f]/g, "")
    .replaceAll(/[^a-zA-Z0-9._-]+/g, "-")
    .replaceAll(/^-+|-+$/g, "")
    .toLowerCase();

  const base = normalized.length > 0 ? normalized.slice(0, 80) : "piece";
  return `sheetmusic-learner-${base}.zip`;
}

export function extractFilenameFromContentDisposition(
  contentDisposition: string | null,
  fallbackTitle: string,
): string {
  if (contentDisposition) {
    const utf8Match = /filename\*=UTF-8''([^;\s]+)/i.exec(contentDisposition);
    if (utf8Match?.[1]) {
      try {
        return decodeURIComponent(utf8Match[1]);
      } catch {
        // Fall through to standard filename or fallback
      }
    }

    const quotedMatch = /filename="([^"]+)"/i.exec(contentDisposition);
    if (quotedMatch?.[1]) {
      return quotedMatch[1];
    }

    const plainMatch = /filename=([^;\s]+)/i.exec(contentDisposition);
    if (plainMatch?.[1]) {
      return plainMatch[1];
    }
  }

  return sanitizeDownloadFilename(fallbackTitle);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
