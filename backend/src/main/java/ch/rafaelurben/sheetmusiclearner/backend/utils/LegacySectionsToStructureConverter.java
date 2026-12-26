/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.utils;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.TempoEventType;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.*;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

/**
 * Converts legacy flat {@code sections} rows for a single piece into a {@link
 * PieceStructureDocument}.
 */
public final class LegacySectionsToStructureConverter {

  private static final int DEFAULT_NUMERATOR = 4;
  private static final int DEFAULT_DENOMINATOR = 4;
  private static final double DEFAULT_BPM = 120.0;

  private LegacySectionsToStructureConverter() {}

  public record LegacySectionRow(
      UUID id,
      int position,
      String name,
      Integer timeSignatureNumerator,
      Integer timeSignatureDenominator,
      Integer barCount,
      Integer bpm,
      Integer repeatCount,
      Boolean pauseAfterSection,
      UUID scoreSheetId,
      Float posX1,
      Float posY1,
      Float posX2,
      Float posY2) {}

  public static PieceStructureDocument convert(List<LegacySectionRow> legacyRows) {
    if (legacyRows == null || legacyRows.isEmpty()) {
      return PieceStructureDocument.empty();
    }

    List<LegacySectionRow> sorted =
        legacyRows.stream().sorted(Comparator.comparingInt(LegacySectionRow::position)).toList();

    List<MeterChange> meterChanges = new ArrayList<>();
    List<TempoEvent> tempoEvents = new ArrayList<>();
    List<RepeatRule> repeatRules = new ArrayList<>();
    List<PauseRule> pauseRules = new ArrayList<>();
    List<VisualSection> sections = new ArrayList<>();

    int currentBar = 1;
    Integer lastNumerator = null;
    Integer lastDenominator = null;
    Double lastBpm = null;

    for (int i = 0; i < sorted.size(); i++) {
      LegacySectionRow row = sorted.get(i);
      int barCount = row.barCount() != null && row.barCount() > 0 ? row.barCount() : 1;
      int startBar = currentBar;
      int endBar = startBar + barCount - 1;

      int numerator =
          row.timeSignatureNumerator() != null && row.timeSignatureNumerator() > 0
              ? row.timeSignatureNumerator()
              : DEFAULT_NUMERATOR;
      int denominator =
          row.timeSignatureDenominator() != null && row.timeSignatureDenominator() > 0
              ? row.timeSignatureDenominator()
              : DEFAULT_DENOMINATOR;
      double bpm = row.bpm() != null && row.bpm() > 0 ? row.bpm().doubleValue() : DEFAULT_BPM;

      if (lastNumerator == null
          || lastDenominator == null
          || lastNumerator != numerator
          || lastDenominator != denominator) {
        meterChanges.add(
            MeterChange.builder()
                .id(UUID.randomUUID())
                .startBar(startBar)
                .numerator(numerator)
                .denominator(denominator)
                .build());
        lastNumerator = numerator;
        lastDenominator = denominator;
      }

      if (lastBpm == null || Double.compare(lastBpm, bpm) != 0) {
        tempoEvents.add(
            TempoEvent.builder()
                .id(UUID.randomUUID())
                .type(TempoEventType.SET)
                .startBar(startBar)
                .startBeat(1.0)
                .targetBpm(bpm)
                .build());
        lastBpm = bpm;
      }

      if (row.repeatCount() != null && row.repeatCount() > 1) {
        repeatRules.add(
            RepeatRule.builder()
                .id(UUID.randomUUID())
                .startBar(startBar)
                .endBar(endBar)
                .repeatCount(row.repeatCount())
                .voltas(new ArrayList<>())
                .build());
      }

      if (Boolean.TRUE.equals(row.pauseAfterSection())) {
        pauseRules.add(PauseRule.builder().id(UUID.randomUUID()).afterBar(endBar).build());
      }

      sections.add(
          VisualSection.builder()
              .id(row.id() != null ? row.id() : UUID.randomUUID())
              .position(i)
              .name(row.name() != null && !row.name().isBlank() ? row.name() : "Section " + (i + 1))
              .startBar(startBar)
              .endBar(endBar)
              .scoreSheetId(row.scoreSheetId())
              .posX1(row.posX1() != null ? row.posX1() : 0f)
              .posY1(row.posY1() != null ? row.posY1() : 0f)
              .posX2(row.posX2() != null ? row.posX2() : 1f)
              .posY2(row.posY2() != null ? row.posY2() : 1f)
              .build());

      currentBar = endBar + 1;
    }

    return PieceStructureDocument.builder()
        .schemaVersion(PieceStructureDocument.CURRENT_SCHEMA_VERSION)
        .totalBars(currentBar - 1)
        .meterChanges(meterChanges)
        .tempoEvents(tempoEvents)
        .repeatRules(repeatRules)
        .pauseRules(pauseRules)
        .sections(sections)
        .build();
  }
}
