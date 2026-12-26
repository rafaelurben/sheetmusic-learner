/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceStructureDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.TempoCurve;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.TempoEventType;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PieceStructureUpdatedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PieceStructureCommandRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.PieceStructureMapper;
import ch.rafaelurben.sheetmusiclearner.backend.model.Piece;
import ch.rafaelurben.sheetmusiclearner.backend.model.PieceStructure;
import ch.rafaelurben.sheetmusiclearner.backend.model.ScoreSheet;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.*;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PieceRepository;
import ch.rafaelurben.sheetmusiclearner.backend.utils.Destinations;
import java.util.*;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
@Slf4j
public class PieceStructureCommandServiceImpl implements PieceStructureCommandService {

  private final PieceRepository pieceRepository;
  private final PermissionService permissionService;
  private final PieceStructureValidator validator;
  private final PieceStructureMapper structureMapper;
  private final MessagingService messagingService;
  private final ObjectMapper objectMapper;

  private record SetTotalBarsPayload(Integer totalBars) {}

  private record BarShiftPayload(Integer atBar, Integer count) {}

  private record IdPayload(UUID id) {}

  private record ReorderSectionsPayload(List<UUID> sectionIds) {}

  private record UpsertSectionPayload(
      UUID id,
      Integer position,
      String name,
      Integer startBar,
      Integer endBar,
      UUID scoreSheetId,
      Float posX1,
      Float posY1,
      Float posX2,
      Float posY2) {}

  private record UpsertMeterChangePayload(
      UUID id, Integer startBar, Integer numerator, Integer denominator) {}

  private record UpsertTempoEventPayload(
      UUID id,
      TempoEventType type,
      Integer startBar,
      Double startBeat,
      Integer endBar,
      Double endBeat,
      Double startBpm,
      Double targetBpm,
      TempoCurve curve,
      String label) {}

  private record UpsertRepeatRulePayload(
      UUID id, Integer startBar, Integer endBar, Integer repeatCount, List<Volta> voltas) {}

  private record UpsertPauseRulePayload(UUID id, Integer afterBar, Integer onPass) {}

  @Override
  @Transactional
  public PieceStructureDto applyCommand(
      User user, UUID pieceId, PieceStructureCommandRequestDto request) {
    Piece piece =
        pieceRepository
            .findById(pieceId)
            .orElseThrow(() -> new ObjectNotFoundException("Piece not found"));
    permissionService.ensurePermission(
        piece, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    PieceStructure structureEntity = piece.getStructure();
    if (structureEntity == null) {
      structureEntity = PieceStructure.emptyFor(piece);
      piece.setStructure(structureEntity);
    }

    if (!Objects.equals(structureEntity.getVersion(), request.expectedVersion())) {
      throw new BadRequestException(
          "Structure version conflict: expected "
              + request.expectedVersion()
              + ", current is "
              + structureEntity.getVersion());
    }

    PieceStructureDocument doc = structureEntity.getStructure().copy();
    JsonNode payload = request.payload();

    switch (request.commandType()) {
      case SET_TOTAL_BARS ->
          applySetTotalBars(doc, parsePayload(payload, SetTotalBarsPayload.class));
      case INSERT_BARS -> applyInsertBars(doc, parsePayload(payload, BarShiftPayload.class));
      case DELETE_BARS -> applyDeleteBars(doc, parsePayload(payload, BarShiftPayload.class));
      case UPSERT_SECTION ->
          applyUpsertSection(doc, parsePayload(payload, UpsertSectionPayload.class));
      case REMOVE_SECTION -> applyRemoveSection(doc, parsePayload(payload, IdPayload.class));
      case REORDER_SECTIONS ->
          applyReorderSections(doc, parsePayload(payload, ReorderSectionsPayload.class));
      case UPSERT_METER_CHANGE ->
          applyUpsertMeterChange(doc, parsePayload(payload, UpsertMeterChangePayload.class));
      case REMOVE_METER_CHANGE ->
          applyRemoveMeterChange(doc, parsePayload(payload, IdPayload.class));
      case UPSERT_TEMPO_EVENT ->
          applyUpsertTempoEvent(doc, parsePayload(payload, UpsertTempoEventPayload.class));
      case REMOVE_TEMPO_EVENT -> applyRemoveTempoEvent(doc, parsePayload(payload, IdPayload.class));
      case UPSERT_REPEAT_RULE ->
          applyUpsertRepeatRule(doc, parsePayload(payload, UpsertRepeatRulePayload.class));
      case REMOVE_REPEAT_RULE -> applyRemoveRepeatRule(doc, parsePayload(payload, IdPayload.class));
      case UPSERT_PAUSE_RULE ->
          applyUpsertPauseRule(doc, parsePayload(payload, UpsertPauseRulePayload.class));
      case REMOVE_PAUSE_RULE -> applyRemovePauseRule(doc, parsePayload(payload, IdPayload.class));
    }

    sortTracks(doc);

    Set<UUID> validScoreSheetIds =
        piece.getScoreSheets() == null
            ? Set.of()
            : piece.getScoreSheets().stream().map(ScoreSheet::getId).collect(Collectors.toSet());
    validator.validate(doc, validScoreSheetIds);

    structureEntity.setStructure(doc);
    structureEntity.setVersion(structureEntity.getVersion() + 1);
    pieceRepository.saveAndFlush(piece);

    PieceStructureDto dto = structureMapper.toDto(structureEntity);
    messagingService.send(
        Destinations.topicPiece(pieceId), new PieceStructureUpdatedEvent(dto).asDto());
    return dto;
  }

  private <T> T parsePayload(JsonNode node, Class<T> clazz) {
    try {
      T value = objectMapper.treeToValue(node, clazz);
      if (value == null) {
        throw new BadRequestException("Command payload must not be null");
      }
      return value;
    } catch (BadRequestException e) {
      throw e;
    } catch (Exception e) {
      throw new BadRequestException("Invalid command payload: " + e.getMessage());
    }
  }

  private void ensureDefaultsForNonEmptyTimeline(PieceStructureDocument doc) {
    if (doc.getTotalBars() <= 0) {
      return;
    }
    if (doc.getMeterChanges().isEmpty()) {
      doc.getMeterChanges()
          .add(
              MeterChange.builder()
                  .id(UUID.randomUUID())
                  .startBar(1)
                  .numerator(4)
                  .denominator(4)
                  .build());
    }
    if (doc.getTempoEvents().isEmpty()) {
      doc.getTempoEvents()
          .add(
              TempoEvent.builder()
                  .id(UUID.randomUUID())
                  .type(TempoEventType.SET)
                  .startBar(1)
                  .startBeat(1.0)
                  .targetBpm(120.0)
                  .build());
    }
  }

  private void applySetTotalBars(PieceStructureDocument doc, SetTotalBarsPayload payload) {
    if (payload.totalBars() == null || payload.totalBars() < 0) {
      throw new BadRequestException("totalBars must be >= 0");
    }
    doc.setTotalBars(payload.totalBars());
    if (payload.totalBars() == 0) {
      doc.getMeterChanges().clear();
      doc.getTempoEvents().clear();
      doc.getRepeatRules().clear();
      doc.getPauseRules().clear();
      doc.getSections().clear();
    } else {
      ensureDefaultsForNonEmptyTimeline(doc);
    }
  }

  private void applyInsertBars(PieceStructureDocument doc, BarShiftPayload payload) {
    if (payload.atBar() == null
        || payload.count() == null
        || payload.count() < 1
        || payload.atBar() < 1
        || payload.atBar() > doc.getTotalBars() + 1) {
      throw new BadRequestException("Invalid insert bars parameters");
    }
    int atBar = payload.atBar();
    int count = payload.count();
    doc.setTotalBars(doc.getTotalBars() + count);

    for (MeterChange mc : doc.getMeterChanges()) {
      if (mc.getStartBar() >= atBar && !(atBar == 1 && mc.getStartBar() == 1)) {
        mc.setStartBar(mc.getStartBar() + count);
      }
    }
    for (TempoEvent te : doc.getTempoEvents()) {
      boolean isInitial =
          atBar == 1
              && te.getType() == TempoEventType.SET
              && te.getStartBar() == 1
              && Double.compare(te.getStartBeat(), 1.0) == 0;
      if (!isInitial && te.getStartBar() >= atBar) {
        te.setStartBar(te.getStartBar() + count);
      }
      if (te.getEndBar() != null && te.getEndBar() >= atBar) {
        te.setEndBar(te.getEndBar() + count);
      }
    }
    for (RepeatRule rr : doc.getRepeatRules()) {
      if (rr.getStartBar() >= atBar) {
        rr.setStartBar(rr.getStartBar() + count);
      }
      if (rr.getEndBar() >= atBar) {
        rr.setEndBar(rr.getEndBar() + count);
      }
    }
    for (PauseRule pr : doc.getPauseRules()) {
      if (pr.getAfterBar() >= atBar) {
        pr.setAfterBar(pr.getAfterBar() + count);
      }
    }
    for (VisualSection s : doc.getSections()) {
      if (s.getStartBar() >= atBar) {
        s.setStartBar(s.getStartBar() + count);
      }
      if (s.getEndBar() >= atBar) {
        s.setEndBar(s.getEndBar() + count);
      }
    }

    ensureDefaultsForNonEmptyTimeline(doc);
  }

  private void applyDeleteBars(PieceStructureDocument doc, BarShiftPayload payload) {
    if (payload.atBar() == null
        || payload.count() == null
        || payload.count() < 1
        || payload.atBar() < 1
        || payload.atBar() + payload.count() - 1 > doc.getTotalBars()) {
      throw new BadRequestException("Invalid delete bars parameters");
    }
    int startDel = payload.atBar();
    int count = payload.count();
    int endDel = startDel + count - 1;
    int newTotal = doc.getTotalBars() - count;
    doc.setTotalBars(newTotal);

    if (newTotal == 0) {
      doc.getMeterChanges().clear();
      doc.getTempoEvents().clear();
      doc.getRepeatRules().clear();
      doc.getPauseRules().clear();
      doc.getSections().clear();
      return;
    }

    // Meter changes: preserve active meter at bar 1 if bar 1 was deleted
    MeterChange meterBeforeDeletion = null;
    for (MeterChange mc : doc.getMeterChanges()) {
      if (mc.getStartBar() <= endDel) {
        meterBeforeDeletion = mc;
      }
    }
    doc.getMeterChanges()
        .removeIf(mc -> mc.getStartBar() >= startDel && mc.getStartBar() <= endDel);
    for (MeterChange mc : doc.getMeterChanges()) {
      if (mc.getStartBar() > endDel) {
        mc.setStartBar(mc.getStartBar() - count);
      }
    }
    if (doc.getMeterChanges().stream().noneMatch(mc -> mc.getStartBar() == 1)) {
      MeterChange fallback =
          meterBeforeDeletion != null
              ? meterBeforeDeletion.copy()
              : MeterChange.builder().numerator(4).denominator(4).build();
      fallback.setId(UUID.randomUUID());
      fallback.setStartBar(1);
      doc.getMeterChanges().add(fallback);
    }

    // Tempo events: preserve active BPM at 1:1 if initial event was deleted
    double fallbackBpm = 120.0;
    for (TempoEvent te : doc.getTempoEvents()) {
      if (te.getStartBar() <= endDel) {
        fallbackBpm = te.getTargetBpm();
      }
    }
    Iterator<TempoEvent> teIt = doc.getTempoEvents().iterator();
    while (teIt.hasNext()) {
      TempoEvent te = teIt.next();
      if (te.getType() == TempoEventType.SET) {
        if (te.getStartBar() >= startDel && te.getStartBar() <= endDel) {
          teIt.remove();
        } else if (te.getStartBar() > endDel) {
          te.setStartBar(te.getStartBar() - count);
        }
      } else {
        int s = te.getStartBar();
        int e = te.getEndBar();
        if (s >= startDel && e <= endDel) {
          teIt.remove();
        } else {
          int newStart = s > endDel ? s - count : Math.min(s, startDel);
          int newEnd = e > endDel ? e - count : Math.max(startDel - 1, Math.min(e, newTotal));
          if (newStart > newEnd || (newStart == newEnd && te.getStartBeat() >= te.getEndBeat())) {
            teIt.remove();
          } else {
            te.setStartBar(newStart);
            te.setEndBar(newEnd);
          }
        }
      }
    }
    boolean hasInitialTempo =
        doc.getTempoEvents().stream()
            .anyMatch(
                te ->
                    te.getType() == TempoEventType.SET
                        && te.getStartBar() == 1
                        && Double.compare(te.getStartBeat(), 1.0) == 0);
    if (!hasInitialTempo) {
      doc.getTempoEvents()
          .add(
              TempoEvent.builder()
                  .id(UUID.randomUUID())
                  .type(TempoEventType.SET)
                  .startBar(1)
                  .startBeat(1.0)
                  .targetBpm(fallbackBpm)
                  .build());
    }

    // Repeat rules
    Iterator<RepeatRule> rrIt = doc.getRepeatRules().iterator();
    while (rrIt.hasNext()) {
      RepeatRule rr = rrIt.next();
      if (rr.getStartBar() >= startDel && rr.getEndBar() <= endDel) {
        rrIt.remove();
      } else {
        int newStart =
            rr.getStartBar() > endDel
                ? rr.getStartBar() - count
                : Math.min(rr.getStartBar(), startDel);
        int newEnd =
            rr.getEndBar() > endDel
                ? rr.getEndBar() - count
                : Math.min(rr.getEndBar(), startDel - 1);
        if (newStart > newEnd) {
          rrIt.remove();
        } else {
          rr.setStartBar(newStart);
          rr.setEndBar(newEnd);
        }
      }
    }

    // Pause rules
    doc.getPauseRules().removeIf(pr -> pr.getAfterBar() >= startDel && pr.getAfterBar() <= endDel);
    for (PauseRule pr : doc.getPauseRules()) {
      if (pr.getAfterBar() > endDel) {
        pr.setAfterBar(pr.getAfterBar() - count);
      }
    }

    // Visual sections
    Iterator<VisualSection> secIt = doc.getSections().iterator();
    while (secIt.hasNext()) {
      VisualSection s = secIt.next();
      if (s.getStartBar() >= startDel && s.getEndBar() <= endDel) {
        secIt.remove();
      } else {
        int newStart =
            s.getStartBar() > endDel
                ? s.getStartBar() - count
                : Math.min(s.getStartBar(), startDel);
        int newEnd =
            s.getEndBar() > endDel ? s.getEndBar() - count : Math.min(s.getEndBar(), startDel - 1);
        if (newStart > newEnd) {
          secIt.remove();
        } else {
          s.setStartBar(newStart);
          s.setEndBar(newEnd);
        }
      }
    }
    reindexSections(doc.getSections());
  }

  private void applyUpsertSection(PieceStructureDocument doc, UpsertSectionPayload p) {
    if (p.startBar() == null || p.endBar() == null) {
      throw new BadRequestException("Section startBar and endBar are required");
    }
    if (p.endBar() > doc.getTotalBars()) {
      doc.setTotalBars(p.endBar());
      ensureDefaultsForNonEmptyTimeline(doc);
    }

    UUID id = p.id() != null ? p.id() : UUID.randomUUID();
    VisualSection existing =
        doc.getSections().stream().filter(s -> id.equals(s.getId())).findFirst().orElse(null);

    VisualSection target =
        VisualSection.builder()
            .id(id)
            .position(
                p.position() != null
                    ? p.position()
                    : (existing != null ? existing.getPosition() : doc.getSections().size()))
            .name(p.name())
            .startBar(p.startBar())
            .endBar(p.endBar())
            .scoreSheetId(p.scoreSheetId())
            .posX1(p.posX1() != null ? p.posX1() : 0f)
            .posY1(p.posY1() != null ? p.posY1() : 0f)
            .posX2(p.posX2() != null ? p.posX2() : 1f)
            .posY2(p.posY2() != null ? p.posY2() : 1f)
            .build();

    if (existing != null) {
      doc.getSections().remove(existing);
    }
    int insertPos = Math.max(0, Math.min(target.getPosition(), doc.getSections().size()));
    doc.getSections().add(insertPos, target);
    reindexSections(doc.getSections());
  }

  private void applyRemoveSection(PieceStructureDocument doc, IdPayload p) {
    if (p.id() == null) {
      throw new BadRequestException("Section id is required");
    }
    boolean removed = doc.getSections().removeIf(s -> p.id().equals(s.getId()));
    if (!removed) {
      throw new ObjectNotFoundException("Section not found");
    }
    reindexSections(doc.getSections());
  }

  private void applyReorderSections(PieceStructureDocument doc, ReorderSectionsPayload p) {
    if (p.sectionIds() == null || p.sectionIds().size() != doc.getSections().size()) {
      throw new BadRequestException("sectionIds must contain all existing section IDs");
    }
    Map<UUID, VisualSection> byId =
        doc.getSections().stream().collect(Collectors.toMap(VisualSection::getId, s -> s));
    List<VisualSection> reordered = new ArrayList<>();
    for (UUID id : p.sectionIds()) {
      VisualSection s = byId.remove(id);
      if (s == null) {
        throw new BadRequestException("Invalid or duplicate section id in reorder: " + id);
      }
      reordered.add(s);
    }
    reindexSections(reordered);
    doc.setSections(reordered);
  }

  private void applyUpsertMeterChange(PieceStructureDocument doc, UpsertMeterChangePayload p) {
    if (p.startBar() == null || p.numerator() == null || p.denominator() == null) {
      throw new BadRequestException("startBar, numerator, and denominator are required");
    }
    if (p.startBar() > doc.getTotalBars()) {
      doc.setTotalBars(p.startBar());
      ensureDefaultsForNonEmptyTimeline(doc);
    }
    UUID id = p.id() != null ? p.id() : UUID.randomUUID();
    doc.getMeterChanges().removeIf(mc -> id.equals(mc.getId()));
    doc.getMeterChanges()
        .add(
            MeterChange.builder()
                .id(id)
                .startBar(p.startBar())
                .numerator(p.numerator())
                .denominator(p.denominator())
                .build());
  }

  private void applyRemoveMeterChange(PieceStructureDocument doc, IdPayload p) {
    if (p.id() == null) {
      throw new BadRequestException("MeterChange id is required");
    }
    boolean removed = doc.getMeterChanges().removeIf(mc -> p.id().equals(mc.getId()));
    if (!removed) {
      throw new ObjectNotFoundException("MeterChange not found");
    }
  }

  private void applyUpsertTempoEvent(PieceStructureDocument doc, UpsertTempoEventPayload p) {
    if (p.type() == null
        || p.startBar() == null
        || p.startBeat() == null
        || p.targetBpm() == null) {
      throw new BadRequestException("type, startBar, startBeat, and targetBpm are required");
    }
    int maxBar = p.endBar() != null ? Math.max(p.startBar(), p.endBar()) : p.startBar();
    if (maxBar > doc.getTotalBars()) {
      doc.setTotalBars(maxBar);
      ensureDefaultsForNonEmptyTimeline(doc);
    }
    UUID id = p.id() != null ? p.id() : UUID.randomUUID();
    doc.getTempoEvents().removeIf(te -> id.equals(te.getId()));
    doc.getTempoEvents()
        .add(
            TempoEvent.builder()
                .id(id)
                .type(p.type())
                .startBar(p.startBar())
                .startBeat(p.startBeat())
                .endBar(p.endBar())
                .endBeat(p.endBeat())
                .startBpm(p.startBpm())
                .targetBpm(p.targetBpm())
                .curve(p.curve())
                .label(p.label())
                .build());
  }

  private void applyRemoveTempoEvent(PieceStructureDocument doc, IdPayload p) {
    if (p.id() == null) {
      throw new BadRequestException("TempoEvent id is required");
    }
    boolean removed = doc.getTempoEvents().removeIf(te -> p.id().equals(te.getId()));
    if (!removed) {
      throw new ObjectNotFoundException("TempoEvent not found");
    }
  }

  private void applyUpsertRepeatRule(PieceStructureDocument doc, UpsertRepeatRulePayload p) {
    if (p.startBar() == null || p.endBar() == null || p.repeatCount() == null) {
      throw new BadRequestException("startBar, endBar, and repeatCount are required");
    }
    UUID id = p.id() != null ? p.id() : UUID.randomUUID();
    doc.getRepeatRules().removeIf(rr -> id.equals(rr.getId()));
    doc.getRepeatRules()
        .add(
            RepeatRule.builder()
                .id(id)
                .startBar(p.startBar())
                .endBar(p.endBar())
                .repeatCount(p.repeatCount())
                .voltas(p.voltas() != null ? new ArrayList<>(p.voltas()) : new ArrayList<>())
                .build());
  }

  private void applyRemoveRepeatRule(PieceStructureDocument doc, IdPayload p) {
    if (p.id() == null) {
      throw new BadRequestException("RepeatRule id is required");
    }
    boolean removed = doc.getRepeatRules().removeIf(rr -> p.id().equals(rr.getId()));
    if (!removed) {
      throw new ObjectNotFoundException("RepeatRule not found");
    }
  }

  private void applyUpsertPauseRule(PieceStructureDocument doc, UpsertPauseRulePayload p) {
    if (p.afterBar() == null) {
      throw new BadRequestException("afterBar is required");
    }
    UUID id = p.id() != null ? p.id() : UUID.randomUUID();
    doc.getPauseRules().removeIf(pr -> id.equals(pr.getId()));
    doc.getPauseRules()
        .add(PauseRule.builder().id(id).afterBar(p.afterBar()).onPass(p.onPass()).build());
  }

  private void applyRemovePauseRule(PieceStructureDocument doc, IdPayload p) {
    if (p.id() == null) {
      throw new BadRequestException("PauseRule id is required");
    }
    boolean removed = doc.getPauseRules().removeIf(pr -> p.id().equals(pr.getId()));
    if (!removed) {
      throw new ObjectNotFoundException("PauseRule not found");
    }
  }

  private void reindexSections(List<VisualSection> sections) {
    for (int i = 0; i < sections.size(); i++) {
      sections.get(i).setPosition(i);
    }
  }

  private void sortTracks(PieceStructureDocument doc) {
    doc.getMeterChanges().sort(Comparator.comparingInt(MeterChange::getStartBar));
    doc.getTempoEvents()
        .sort(
            Comparator.comparingInt(TempoEvent::getStartBar)
                .thenComparingDouble(TempoEvent::getStartBeat)
                .thenComparingInt(te -> te.getType() == TempoEventType.SET ? 0 : 1));
    doc.getRepeatRules()
        .sort(
            Comparator.comparingInt(RepeatRule::getStartBar)
                .thenComparing(Comparator.comparingInt(RepeatRule::getEndBar).reversed()));
    doc.getPauseRules()
        .sort(
            Comparator.comparingInt(PauseRule::getAfterBar)
                .thenComparing(pr -> pr.getOnPass() != null ? pr.getOnPass() : Integer.MAX_VALUE));
    doc.getSections().sort(Comparator.comparingInt(VisualSection::getPosition));
  }
}
