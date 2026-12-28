/*
 * (C) 2026. - Rafael Urben
 */
import type { PieceHistoryRevisionDto } from "@/api/generated/openapi";

export interface RevisionDayGroup {
  dayKey: string;
  date: Date;
  label: string;
  revisions: PieceHistoryRevisionDto[];
}

function getLocalDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDayLabel(date: Date, now: Date = new Date()): string {
  const dayKey = getLocalDayKey(date);
  if (dayKey === getLocalDayKey(now)) {
    return "Today";
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey === getLocalDayKey(yesterday)) {
    return "Yesterday";
  }

  return date.toLocaleDateString(undefined, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function groupRevisionsByDay(
  revisions: PieceHistoryRevisionDto[],
  now: Date = new Date(),
): RevisionDayGroup[] {
  const groupsByKey = new Map<string, RevisionDayGroup>();

  for (const revision of revisions) {
    const date = new Date(revision.timestamp);
    const dayKey = getLocalDayKey(date);
    const existing = groupsByKey.get(dayKey);
    if (existing) {
      existing.revisions.push(revision);
    } else {
      groupsByKey.set(dayKey, {
        dayKey,
        date,
        label: formatDayLabel(date, now),
        revisions: [revision],
      });
    }
  }

  return Array.from(groupsByKey.values());
}
