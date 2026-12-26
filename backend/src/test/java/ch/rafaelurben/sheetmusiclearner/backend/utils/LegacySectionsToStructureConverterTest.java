/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.utils;

import static org.junit.jupiter.api.Assertions.*;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.TempoEventType;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.*;
import ch.rafaelurben.sheetmusiclearner.backend.utils.LegacySectionsToStructureConverter.LegacySectionRow;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class LegacySectionsToStructureConverterTest {

  @Test
  void testConvertEmptyReturnsEmptyDocument() {
    PieceStructureDocument doc = LegacySectionsToStructureConverter.convert(List.of());

    assertEquals(PieceStructureDocument.CURRENT_SCHEMA_VERSION, doc.getSchemaVersion());
    assertEquals(0, doc.getTotalBars());
    assertTrue(doc.getMeterChanges().isEmpty());
    assertTrue(doc.getTempoEvents().isEmpty());
    assertTrue(doc.getRepeatRules().isEmpty());
    assertTrue(doc.getPauseRules().isEmpty());
    assertTrue(doc.getSections().isEmpty());
  }

  @Test
  void testConvertMultipleSectionsDeduplicatesMeterAndTempoAndPreservesRepeatsAndPauses() {
    UUID sheet1 = UUID.randomUUID();
    UUID sheet2 = UUID.randomUUID();
    UUID sec1Id = UUID.randomUUID();
    UUID sec2Id = UUID.randomUUID();
    UUID sec3Id = UUID.randomUUID();

    // Unsorted input to verify position sorting
    List<LegacySectionRow> rows =
        List.of(
            new LegacySectionRow(
                sec3Id, 2, "Outro", 3, 4, 6, 90, 1, true, sheet2, 0.1f, 0.5f, 0.9f, 0.8f),
            new LegacySectionRow(
                sec1Id, 0, "Intro", 4, 4, 4, 120, 1, false, sheet1, 0f, 0f, 1f, 0.3f),
            new LegacySectionRow(
                sec2Id, 1, "Verse", 4, 4, 8, 120, 2, false, sheet1, 0f, 0.3f, 1f, 0.6f));

    PieceStructureDocument doc = LegacySectionsToStructureConverter.convert(rows);

    assertEquals(18, doc.getTotalBars());

    // Meter changes: 4/4 at bar 1, 3/4 at bar 13
    assertEquals(2, doc.getMeterChanges().size());
    assertEquals(1, doc.getMeterChanges().get(0).getStartBar());
    assertEquals(4, doc.getMeterChanges().get(0).getNumerator());
    assertEquals(4, doc.getMeterChanges().get(0).getDenominator());
    assertEquals(13, doc.getMeterChanges().get(1).getStartBar());
    assertEquals(3, doc.getMeterChanges().get(1).getNumerator());
    assertEquals(4, doc.getMeterChanges().get(1).getDenominator());

    // Tempo events: 120 BPM at 1:1, 90 BPM at 13:1
    assertEquals(2, doc.getTempoEvents().size());
    assertEquals(TempoEventType.SET, doc.getTempoEvents().get(0).getType());
    assertEquals(1, doc.getTempoEvents().get(0).getStartBar());
    assertEquals(1.0, doc.getTempoEvents().get(0).getStartBeat());
    assertEquals(120.0, doc.getTempoEvents().get(0).getTargetBpm());
    assertEquals(13, doc.getTempoEvents().get(1).getStartBar());
    assertEquals(90.0, doc.getTempoEvents().get(1).getTargetBpm());

    // Repeat rules: Verse (bars 5..12, repeatCount 2, empty voltas)
    assertEquals(1, doc.getRepeatRules().size());
    RepeatRule repeat = doc.getRepeatRules().getFirst();
    assertEquals(5, repeat.getStartBar());
    assertEquals(12, repeat.getEndBar());
    assertEquals(2, repeat.getRepeatCount());
    assertTrue(repeat.getVoltas().isEmpty());

    // Pause rules: after bar 18
    assertEquals(1, doc.getPauseRules().size());
    assertEquals(18, doc.getPauseRules().getFirst().getAfterBar());
    assertNull(doc.getPauseRules().getFirst().getOnPass());

    // Visual sections
    assertEquals(3, doc.getSections().size());
    VisualSection s0 = doc.getSections().get(0);
    assertEquals(sec1Id, s0.getId());
    assertEquals(0, s0.getPosition());
    assertEquals("Intro", s0.getName());
    assertEquals(1, s0.getStartBar());
    assertEquals(4, s0.getEndBar());
    assertEquals(sheet1, s0.getScoreSheetId());

    VisualSection s1 = doc.getSections().get(1);
    assertEquals(sec2Id, s1.getId());
    assertEquals(1, s1.getPosition());
    assertEquals(5, s1.getStartBar());
    assertEquals(12, s1.getEndBar());

    VisualSection s2 = doc.getSections().get(2);
    assertEquals(sec3Id, s2.getId());
    assertEquals(2, s2.getPosition());
    assertEquals(13, s2.getStartBar());
    assertEquals(18, s2.getEndBar());
    assertEquals(sheet2, s2.getScoreSheetId());
  }

  @Test
  void testConvertHandlesNullsWithSafeDefaults() {
    LegacySectionRow row =
        new LegacySectionRow(
            null, 0, null, null, null, null, null, null, null, null, null, null, null, null);

    PieceStructureDocument doc = LegacySectionsToStructureConverter.convert(List.of(row));

    assertEquals(1, doc.getTotalBars());
    assertEquals(4, doc.getMeterChanges().getFirst().getNumerator());
    assertEquals(4, doc.getMeterChanges().getFirst().getDenominator());
    assertEquals(120.0, doc.getTempoEvents().getFirst().getTargetBpm());
    assertEquals("Section 1", doc.getSections().getFirst().getName());
    assertEquals(0f, doc.getSections().getFirst().getPosX1());
    assertEquals(1f, doc.getSections().getFirst().getPosX2());
  }
}
