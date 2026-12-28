/*
 * (C) 2026. - Rafael Urben
 */

export type InspectorTab = "sections" | "tempo" | "repeats" | "meter";

export type TimelineSelection =
  | { type: "section"; id: string }
  | { type: "meter"; id: string }
  | { type: "tempo"; id: string }
  | { type: "repeat"; id: string }
  | { type: "volta"; id: string; repeatRuleId: string };

export function getInspectorTabForSelection(
  selection: TimelineSelection,
): InspectorTab {
  switch (selection.type) {
    case "section":
      return "sections";
    case "meter":
      return "meter";
    case "tempo":
      return "tempo";
    case "repeat":
    case "volta":
      return "repeats";
  }
}
