/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.TempoEventType;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.*;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/** Validates all musical and referential invariants of a {@link PieceStructureDocument}. */
@Component
public class PieceStructureValidator {

  private static final int MAX_SECTION_NAME_LENGTH = 25;
  private static final int MAX_TEMPO_LABEL_LENGTH = 40;
  private static final Pattern BEAT_PATTERN_REGEX = Pattern.compile("^[BXx-]+$");

  public void validate(PieceStructureDocument doc, Set<UUID> validScoreSheetIds) {
    if (doc == null) {
      throw new BadRequestException("Piece structure must not be null");
    }
    if (doc.getTotalBars() < 0) {
      throw new BadRequestException("Total bars must be >= 0");
    }

    int totalBars = doc.getTotalBars();
    List<MeterChange> meterChanges =
        doc.getMeterChanges() != null ? doc.getMeterChanges() : List.of();
    List<TempoEvent> tempoEvents = doc.getTempoEvents() != null ? doc.getTempoEvents() : List.of();
    List<RepeatRule> repeatRules = doc.getRepeatRules() != null ? doc.getRepeatRules() : List.of();
    List<PauseRule> pauseRules = doc.getPauseRules() != null ? doc.getPauseRules() : List.of();
    List<VisualSection> sections = doc.getSections() != null ? doc.getSections() : List.of();

    if (totalBars == 0) {
      if (!meterChanges.isEmpty()
          || !tempoEvents.isEmpty()
          || !repeatRules.isEmpty()
          || !pauseRules.isEmpty()
          || !sections.isEmpty()) {
        throw new BadRequestException("Structure tracks must be empty when totalBars is 0");
      }
      return;
    }

    validateMeterChanges(meterChanges, totalBars);
    validateTempoEvents(tempoEvents, meterChanges, totalBars);
    validateRepeatRules(repeatRules, totalBars);
    validatePauseRules(pauseRules, totalBars);
    validateSections(sections, totalBars, validScoreSheetIds);
  }

  private void validateMeterChanges(List<MeterChange> meterChanges, int totalBars) {
    if (meterChanges.isEmpty()) {
      throw new BadRequestException("At least one meter change at bar 1 is required");
    }
    Set<Integer> seenBars = new HashSet<>();
    int prevBar = 0;
    for (MeterChange mc : meterChanges) {
      if (mc.getId() == null) {
        throw new BadRequestException("Meter change id must not be null");
      }
      if (mc.getStartBar() < 1 || mc.getStartBar() > totalBars) {
        throw new BadRequestException("Meter change startBar out of range: " + mc.getStartBar());
      }
      if (mc.getStartBar() <= prevBar || !seenBars.add(mc.getStartBar())) {
        throw new BadRequestException(
            "Meter changes must be strictly sorted with unique startBar values");
      }
      if (mc.getNumerator() < 1 || mc.getDenominator() < 1) {
        throw new BadRequestException("Time signature numerator and denominator must be >= 1");
      }
      if (mc.getBeatPattern() != null) {
        if (mc.getBeatPattern().length() != mc.getNumerator()
            || !BEAT_PATTERN_REGEX.matcher(mc.getBeatPattern()).matches()) {
          throw new BadRequestException(
              "Meter change beatPattern must match ^[BXx-]+$ and have length equal to numerator");
        }
      }
      prevBar = mc.getStartBar();
    }
    if (meterChanges.getFirst().getStartBar() != 1) {
      throw new BadRequestException("First meter change must start at bar 1");
    }
  }

  private void validateTempoEvents(
      List<TempoEvent> tempoEvents, List<MeterChange> meterChanges, int totalBars) {
    if (tempoEvents.isEmpty()) {
      throw new BadRequestException("At least one initial tempo event at bar 1 beat 1 is required");
    }
    TempoEvent first = tempoEvents.getFirst();
    if (first.getType() != TempoEventType.SET
        || first.getStartBar() != 1
        || Double.compare(first.getStartBeat(), 1.0) != 0) {
      throw new BadRequestException("First tempo event must be a SET event at bar 1, beat 1.0");
    }

    TempoEvent lastRamp = null;
    for (TempoEvent event : tempoEvents) {
      if (event.getId() == null) {
        throw new BadRequestException("Tempo event id must not be null");
      }
      if (event.getType() == null) {
        throw new BadRequestException("Tempo event type must not be null");
      }
      validateBarBeat(event.getStartBar(), event.getStartBeat(), meterChanges, totalBars, "start");
      if (!Double.isFinite(event.getTargetBpm()) || event.getTargetBpm() <= 0) {
        throw new BadRequestException("Tempo targetBpm must be > 0");
      }
      if (event.getLabel() != null && event.getLabel().length() > MAX_TEMPO_LABEL_LENGTH) {
        throw new BadRequestException(
            "Tempo label must be at most " + MAX_TEMPO_LABEL_LENGTH + " characters");
      }

      if (event.getType() == TempoEventType.SET) {
        if (event.getEndBar() != null
            || event.getEndBeat() != null
            || event.getStartBpm() != null
            || event.getCurve() != null) {
          throw new BadRequestException(
              "SET tempo event must not specify endBar, endBeat, startBpm, or curve");
        }
      } else if (event.getType() == TempoEventType.RAMP) {
        if (event.getEndBar() == null || event.getEndBeat() == null || event.getCurve() == null) {
          throw new BadRequestException("RAMP tempo event must specify endBar, endBeat, and curve");
        }
        validateBarBeat(event.getEndBar(), event.getEndBeat(), meterChanges, totalBars, "end");
        if (comparePos(
                event.getStartBar(), event.getStartBeat(), event.getEndBar(), event.getEndBeat())
            >= 0) {
          throw new BadRequestException("RAMP end position must be strictly after start position");
        }
        if (event.getStartBpm() != null
            && (!Double.isFinite(event.getStartBpm()) || event.getStartBpm() <= 0)) {
          throw new BadRequestException("RAMP startBpm must be > 0 when provided");
        }
        if (lastRamp != null
            && comparePos(
                    lastRamp.getEndBar(),
                    lastRamp.getEndBeat(),
                    event.getStartBar(),
                    event.getStartBeat())
                > 0) {
          throw new BadRequestException("RAMP tempo events must not overlap");
        }
        lastRamp = event;
      }
    }
  }

  private void validateRepeatRules(List<RepeatRule> repeatRules, int totalBars) {
    for (RepeatRule rule : repeatRules) {
      if (rule.getId() == null) {
        throw new BadRequestException("Repeat rule id must not be null");
      }
      if (rule.getStartBar() < 1
          || rule.getEndBar() > totalBars
          || rule.getStartBar() > rule.getEndBar()) {
        throw new BadRequestException(
            "Repeat rule range ["
                + rule.getStartBar()
                + ", "
                + rule.getEndBar()
                + "] is invalid for totalBars="
                + totalBars);
      }
      if (rule.getRepeatCount() < 2) {
        throw new BadRequestException("Repeat count must be >= 2");
      }
      validateVoltas(rule);
    }

    for (int i = 0; i < repeatRules.size(); i++) {
      RepeatRule a = repeatRules.get(i);
      for (int j = i + 1; j < repeatRules.size(); j++) {
        RepeatRule b = repeatRules.get(j);
        boolean disjoint = a.getEndBar() < b.getStartBar() || b.getEndBar() < a.getStartBar();
        if (disjoint) {
          continue;
        }
        boolean sameBounds = a.getStartBar() == b.getStartBar() && a.getEndBar() == b.getEndBar();
        boolean aContainsB = a.getStartBar() <= b.getStartBar() && b.getEndBar() <= a.getEndBar();
        boolean bContainsA = b.getStartBar() <= a.getStartBar() && a.getEndBar() <= b.getEndBar();
        if (sameBounds || (!aContainsB && !bContainsA)) {
          throw new BadRequestException(
              "Repeat rules must be disjoint or strictly nested without identical bounds");
        }
        // Nested repeat must not cross any volta boundary of its enclosing repeat
        RepeatRule outer = aContainsB ? a : b;
        RepeatRule inner = aContainsB ? b : a;
        validateNestedRepeatAgainstVoltas(outer, inner);
      }
    }
  }

  private void validateVoltas(RepeatRule rule) {
    List<Volta> voltas = rule.getVoltas();
    if (voltas == null || voltas.isEmpty()) {
      return;
    }

    Set<Integer> assignedPasses = new HashSet<>();
    for (int i = 0; i < voltas.size(); i++) {
      Volta v = voltas.get(i);
      if (v.getId() == null) {
        throw new BadRequestException("Volta id must not be null");
      }
      if (v.getStartBar() < rule.getStartBar()
          || v.getEndBar() > rule.getEndBar()
          || v.getStartBar() > v.getEndBar()) {
        throw new BadRequestException(
            "Volta range ["
                + v.getStartBar()
                + ", "
                + v.getEndBar()
                + "] must lie within repeat ["
                + rule.getStartBar()
                + ", "
                + rule.getEndBar()
                + "]");
      }
      if (v.getPasses() == null || v.getPasses().isEmpty()) {
        throw new BadRequestException("Volta must specify at least one pass");
      }
      Set<Integer> localPasses = new HashSet<>();
      for (Integer pass : v.getPasses()) {
        if (pass == null || pass < 1 || pass > rule.getRepeatCount()) {
          throw new BadRequestException(
              "Volta pass " + pass + " out of range [1, " + rule.getRepeatCount() + "]");
        }
        if (!localPasses.add(pass) || !assignedPasses.add(pass)) {
          throw new BadRequestException(
              "Pass " + pass + " is assigned to multiple voltas in the same repeat");
        }
      }

      for (int j = i + 1; j < voltas.size(); j++) {
        Volta other = voltas.get(j);
        boolean disjoint =
            v.getEndBar() < other.getStartBar() || other.getEndBar() < v.getStartBar();
        if (!disjoint) {
          throw new BadRequestException("Voltas within the same repeat must not overlap");
        }
      }
    }
  }

  private void validateNestedRepeatAgainstVoltas(RepeatRule outer, RepeatRule inner) {
    if (outer.getVoltas() == null || outer.getVoltas().isEmpty()) {
      return;
    }
    for (Volta v : outer.getVoltas()) {
      boolean disjoint = inner.getEndBar() < v.getStartBar() || v.getEndBar() < inner.getStartBar();
      boolean insideVolta =
          inner.getStartBar() >= v.getStartBar() && inner.getEndBar() <= v.getEndBar();
      if (!disjoint && !insideVolta) {
        throw new BadRequestException(
            "Nested repeat ["
                + inner.getStartBar()
                + ", "
                + inner.getEndBar()
                + "] must not cross volta boundary ["
                + v.getStartBar()
                + ", "
                + v.getEndBar()
                + "]");
      }
    }
  }

  private void validatePauseRules(List<PauseRule> pauseRules, int totalBars) {
    for (PauseRule rule : pauseRules) {
      if (rule.getId() == null) {
        throw new BadRequestException("Pause rule id must not be null");
      }
      if (rule.getAfterBar() < 1 || rule.getAfterBar() > totalBars) {
        throw new BadRequestException("Pause rule afterBar out of range: " + rule.getAfterBar());
      }
      if (rule.getOnPass() != null && rule.getOnPass() < 1) {
        throw new BadRequestException("Pause rule onPass must be >= 1 when provided");
      }
    }
  }

  private void validateSections(
      List<VisualSection> sections, int totalBars, Set<UUID> validScoreSheetIds) {
    for (VisualSection section : sections) {
      if (section.getId() == null) {
        throw new BadRequestException("Section id must not be null");
      }
      if (section.getName() == null || section.getName().isBlank()) {
        throw new BadRequestException("Section name must not be blank");
      }
      if (section.getName().length() > MAX_SECTION_NAME_LENGTH) {
        throw new BadRequestException(
            "Section name must be at most " + MAX_SECTION_NAME_LENGTH + " characters");
      }
      if (section.getStartBar() < 1
          || section.getEndBar() > totalBars
          || section.getStartBar() > section.getEndBar()) {
        throw new BadRequestException(
            "Section bar range ["
                + section.getStartBar()
                + ", "
                + section.getEndBar()
                + "] is invalid for totalBars="
                + totalBars);
      }
      if (section.getScoreSheetId() != null
          && !validScoreSheetIds.contains(section.getScoreSheetId())) {
        throw new BadRequestException(
            "Section references unknown scoreSheetId: " + section.getScoreSheetId());
      }
      validateCoord(section.getPosX1(), "posX1");
      validateCoord(section.getPosY1(), "posY1");
      validateCoord(section.getPosX2(), "posX2");
      validateCoord(section.getPosY2(), "posY2");
    }
  }

  private void validateCoord(float value, String name) {
    if (!Float.isFinite(value) || value < 0f || value > 1f) {
      throw new BadRequestException(name + " must be within [0, 1]");
    }
  }

  private void validateBarBeat(
      int bar, double beat, List<MeterChange> meterChanges, int totalBars, String label) {
    if (bar < 1 || bar > totalBars) {
      throw new BadRequestException("Tempo " + label + "Bar out of range: " + bar);
    }
    int numerator = getNumeratorAtBar(bar, meterChanges);
    if (!Double.isFinite(beat) || beat < 1.0 || beat >= numerator + 1.0) {
      throw new BadRequestException(
          "Tempo " + label + "Beat out of range [1.0, " + (numerator + 1.0) + "): " + beat);
    }
  }

  private int getNumeratorAtBar(int bar, List<MeterChange> meterChanges) {
    int numerator = 4;
    for (MeterChange mc : meterChanges) {
      if (mc.getStartBar() <= bar) {
        numerator = mc.getNumerator();
      } else {
        break;
      }
    }
    return numerator;
  }

  public static int comparePos(int barA, double beatA, int barB, double beatB) {
    int cmp = Integer.compare(barA, barB);
    return cmp != 0 ? cmp : Double.compare(beatA, beatB);
  }
}
