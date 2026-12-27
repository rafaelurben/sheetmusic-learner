/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model.structure;

import java.io.Serial;
import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PieceStructureDocument implements Serializable {
  @Serial private static final long serialVersionUID = 1L;

  public static final int CURRENT_SCHEMA_VERSION = 1;

  @Builder.Default private int schemaVersion = CURRENT_SCHEMA_VERSION;
  @Builder.Default private int totalBars = 0;
  @Builder.Default private List<MeterChange> meterChanges = new ArrayList<>();
  @Builder.Default private List<TempoEvent> tempoEvents = new ArrayList<>();
  @Builder.Default private List<RepeatRule> repeatRules = new ArrayList<>();
  @Builder.Default private List<PauseRule> pauseRules = new ArrayList<>();
  @Builder.Default private List<VisualSection> sections = new ArrayList<>();

  public static PieceStructureDocument empty() {
    return PieceStructureDocument.builder().build();
  }

  public PieceStructureDocument copy() {
    return PieceStructureDocument.builder()
        .schemaVersion(schemaVersion)
        .totalBars(totalBars)
        .meterChanges(
            meterChanges == null
                ? new ArrayList<>()
                : new ArrayList<>(meterChanges.stream().map(MeterChange::copy).toList()))
        .tempoEvents(
            tempoEvents == null
                ? new ArrayList<>()
                : new ArrayList<>(tempoEvents.stream().map(TempoEvent::copy).toList()))
        .repeatRules(
            repeatRules == null
                ? new ArrayList<>()
                : new ArrayList<>(repeatRules.stream().map(RepeatRule::copy).toList()))
        .pauseRules(
            pauseRules == null
                ? new ArrayList<>()
                : new ArrayList<>(pauseRules.stream().map(PauseRule::copy).toList()))
        .sections(
            sections == null
                ? new ArrayList<>()
                : new ArrayList<>(sections.stream().map(VisualSection::copy).toList()))
        .build();
  }

  /**
   * Clears references to a deleted score sheet across all visual sections.
   *
   * @return true if at least one section was modified
   */
  public boolean clearScoreSheetReferences(UUID scoreSheetId) {
    if (scoreSheetId == null || sections == null) {
      return false;
    }
    boolean modified = false;
    for (VisualSection section : sections) {
      if (scoreSheetId.equals(section.getScoreSheetId())) {
        section.setScoreSheetId(null);
        modified = true;
      }
    }
    return modified;
  }

  /** Remaps score sheet IDs when restoring a historical piece snapshot. */
  public void remapScoreSheetIds(Map<UUID, UUID> scoreSheetIdMap) {
    if (sections == null) {
      return;
    }
    for (VisualSection section : sections) {
      if (section.getScoreSheetId() != null) {
        section.setScoreSheetId(scoreSheetIdMap.get(section.getScoreSheetId()));
      }
    }
  }
}
