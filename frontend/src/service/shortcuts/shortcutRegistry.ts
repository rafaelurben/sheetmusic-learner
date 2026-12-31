/*
 * (C) 2026. - Rafael Urben
 */

export type ShortcutScope =
  "global" | "viewer-playback" | "viewer-view" | "room" | "piece";

export type KeyToken = string;

export interface ShortcutDefinition {
  id: string;
  scope: ShortcutScope;
  /** Key combos; multiple entries represent alternative shortcuts (e.g. P or Space). */
  keyGroups: readonly (readonly KeyToken[])[];
  requiresPlaybackControl?: boolean;
}

export const SHORTCUT_DEFINITIONS: readonly ShortcutDefinition[] = [
  // Global
  {
    id: "global.toggleGuide",
    scope: "global",
    keyGroups: [["?"]],
  },
  {
    id: "global.toggleSidebar",
    scope: "global",
    keyGroups: [["mod", "B"]],
  },
  {
    id: "global.closeOverlay",
    scope: "global",
    keyGroups: [["esc"]],
  },

  // Viewer - Playback
  {
    id: "viewer.playPause",
    scope: "viewer-playback",
    keyGroups: [["P"], ["space"]],
    requiresPlaybackControl: true,
  },
  {
    id: "viewer.prevSection",
    scope: "viewer-playback",
    keyGroups: [["J"], ["arrowLeft"]],
    requiresPlaybackControl: true,
  },
  {
    id: "viewer.nextSection",
    scope: "viewer-playback",
    keyGroups: [["L"], ["arrowRight"]],
    requiresPlaybackControl: true,
  },
  {
    id: "viewer.prevBar",
    scope: "viewer-playback",
    keyGroups: [[","]],
    requiresPlaybackControl: true,
  },
  {
    id: "viewer.nextBar",
    scope: "viewer-playback",
    keyGroups: [["."]],
    requiresPlaybackControl: true,
  },
  {
    id: "viewer.restart",
    scope: "viewer-playback",
    keyGroups: [["R"]],
    requiresPlaybackControl: true,
  },
  {
    id: "viewer.jumpBar",
    scope: "viewer-playback",
    keyGroups: [["B"]],
    requiresPlaybackControl: true,
  },
  {
    id: "viewer.jumpSection",
    scope: "viewer-playback",
    keyGroups: [["S"]],
    requiresPlaybackControl: true,
  },
  {
    id: "viewer.speedDown",
    scope: "viewer-playback",
    keyGroups: [["["], ["-"]],
    requiresPlaybackControl: true,
  },
  {
    id: "viewer.speedUp",
    scope: "viewer-playback",
    keyGroups: [["]"], ["+"]],
    requiresPlaybackControl: true,
  },
  {
    id: "viewer.speedReset",
    scope: "viewer-playback",
    keyGroups: [["0"]],
    requiresPlaybackControl: true,
  },

  // Viewer - View & Options
  {
    id: "viewer.displayOptions",
    scope: "viewer-view",
    keyGroups: [["D"]],
  },
  {
    id: "viewer.playbackOptions",
    scope: "viewer-view",
    keyGroups: [["O"]],
  },
  {
    id: "viewer.fullscreen",
    scope: "viewer-view",
    keyGroups: [["F"]],
  },
  {
    id: "viewer.toggleMetronome",
    scope: "viewer-view",
    keyGroups: [["M"]],
  },
  {
    id: "viewer.toggleTimeline",
    scope: "viewer-view",
    keyGroups: [["T"]],
  },
  {
    id: "viewer.toggleHighlight",
    scope: "viewer-view",
    keyGroups: [["H"]],
  },

  // Room
  {
    id: "room.toggleChat",
    scope: "room",
    keyGroups: [["C"]],
  },

  // Piece
  {
    id: "piece.openPlayer",
    scope: "piece",
    keyGroups: [["P"]],
  },
] as const;

export function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  const nav = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  const platform = nav.userAgentData?.platform ?? navigator.userAgent;
  return /mac|iphone|ipad|ipod/i.test(platform);
}

export function formatKeyToken(
  token: KeyToken,
  isMac: boolean,
  labels: { space: string; esc: string },
): string {
  switch (token) {
    case "mod":
      return isMac ? "⌘" : "Ctrl";
    case "space":
      return labels.space;
    case "esc":
      return labels.esc;
    case "arrowLeft":
      return "←";
    case "arrowRight":
      return "→";
    default:
      return token;
  }
}
