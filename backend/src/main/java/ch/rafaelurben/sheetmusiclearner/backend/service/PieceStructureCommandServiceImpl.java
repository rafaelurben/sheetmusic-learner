/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceStructureDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.TempoEventType;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.PieceStructureUpdatedEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PieceStructureCommandRequestDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request.PieceStructureCommandRequestDto.*;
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

@Service
@RequiredArgsConstructor
@Slf4j
public class PieceStructureCommandServiceImpl implements PieceStructureCommandService {

  private final PieceRepository pieceRepository;
  private final PermissionService permissionService;
  private final PieceStructureValidator validator;
  private final PieceStructureMapper structureMapper;
  private final MessagingService messagingService;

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

    int currentVersion = structureEntity.getVersion() != null ? structureEntity.getVersion() : 0;
    if (!Objects.equals(currentVersion, request.expectedVersion())) {
      throw new BadRequestException(
          "Structure version conflict: expected "
              + request.expectedVersion()
              + ", current is "
              + currentVersion);
    }

    PieceStructureDocument doc = structureEntity.getStructure().copy();

    switch (request) {
      case SetTotalBars cmd -> applySetTotalBars(doc, cmd);
      case InsertBars cmd -> applyInsertBars(doc, cmd);
      case DeleteBars cmd -> applyDeleteBars(doc, cmd);
      case UpsertSection cmd -> applyUpsertSection(doc, cmd);
      case RemoveSection cmd -> applyRemoveSection(doc, cmd);
      case ReorderSections cmd -> applyReorderSections(doc, cmd);
      case UpsertMeterChange cmd -> applyUpsertMeterChange(doc, cmd);
      case RemoveMeterChange cmd -> applyRemoveMeterChange(doc, cmd);
      case UpsertTempoEvent cmd -> applyUpsertTempoEvent(doc, cmd);
      case RemoveTempoEvent cmd -> applyRemoveTempoEvent(doc, cmd);
      case UpsertRepeatRule cmd -> applyUpsertRepeatRule(doc, cmd);
      case RemoveRepeatRule cmd -> applyRemoveRepeatRule(doc, cmd);
      case UpsertPauseRule cmd -> applyUpsertPauseRule(doc, cmd);
      case RemovePauseRule cmd -> applyRemovePauseRule(doc, cmd);
    }

    sortTracks(doc);

    Set<UUID> validScoreSheetIds =
        piece.getScoreSheets() == null
            ? Set.of()
            : piece.getScoreSheets().stream().map(ScoreSheet::getId).collect(Collectors.toSet());
    validator.validate(doc, validScoreSheetIds);

    structureEntity.setStructure(doc);
    pieceRepository.saveAndFlush(piece);

    PieceStructureDto dto = structureMapper.toDto(structureEntity);
    messagingService.send(
        Destinations.topicPiece(pieceId), new PieceStructureUpdatedEvent(dto).asDto());
    return dto;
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

  private void applySetTotalBars(PieceStructureDocument doc, SetTotalBars payload) {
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

  private void applyInsertBars(PieceStructureDocument doc, InsertBars payload) {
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
      if (rr.getVoltas() != null) {
        for (Volta v : rr.getVoltas()) {
          if (v.getStartBar() >= atBar) {
            v.setStartBar(v.getStartBar() + count);
          }
          if (v.getEndBar() >= atBar) {
            v.setEndBar(v.getEndBar() + count);
          }
        }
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

  private void applyDeleteBars(PieceStructureDocument doc, DeleteBars payload) {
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
          if (rr.getVoltas() != null) {
            Iterator<Volta> vIt = rr.getVoltas().iterator();
            while (vIt.hasNext()) {
              Volta v = vIt.next();
              if (v.getStartBar() >= startDel && v.getEndBar() <= endDel) {
                vIt.remove();
              } else {
                int vStart =
                    v.getStartBar() > endDel
                        ? v.getStartBar() - count
                        : Math.min(v.getStartBar(), startDel);
                int vEnd =
                    v.getEndBar() > endDel
                        ? v.getEndBar() - count
                        : Math.min(v.getEndBar(), startDel - 1);
                if (vStart > vEnd) {
                  vIt.remove();
                } else {
                  v.setStartBar(vStart);
                  v.setEndBar(vEnd);
                }
              }
            }
          }
        }
      }
    }

    doc.getPauseRules().removeIf(pr -> pr.getAfterBar() >= startDel && pr.getAfterBar() <= endDel);
    for (PauseRule pr : doc.getPauseRules()) {
      if (pr.getAfterBar() > endDel) {
        pr.setAfterBar(pr.getAfterBar() - count);
      }
    }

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

  private void applyUpsertSection(PieceStructureDocument doc, UpsertSection p) {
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

  private void applyRemoveSection(PieceStructureDocument doc, RemoveSection p) {
    if (p.id() == null) {
      throw new BadRequestException("Section id is required");
    }
    boolean removed = doc.getSections().removeIf(s -> p.id().equals(s.getId()));
    if (!removed) {
      throw new ObjectNotFoundException("Section not found");
    }
    reindexSections(doc.getSections());
  }

  private void applyReorderSections(PieceStructureDocument doc, ReorderSections p) {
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

  private void applyUpsertMeterChange(PieceStructureDocument doc, UpsertMeterChange p) {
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
                .beatPattern(p.beatPattern())
                .bpmDisplayUnit(p.bpmDisplayUnit())
                .build());
  }

  private void applyRemoveMeterChange(PieceStructureDocument doc, RemoveMeterChange p) {
    if (p.id() == null) {
      throw new BadRequestException("MeterChange id is required");
    }
    boolean removed = doc.getMeterChanges().removeIf(mc -> p.id().equals(mc.getId()));
    if (!removed) {
      throw new ObjectNotFoundException("MeterChange not found");
    }
  }

  private void applyUpsertTempoEvent(PieceStructureDocument doc, UpsertTempoEvent p) {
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

  private void applyRemoveTempoEvent(PieceStructureDocument doc, RemoveTempoEvent p) {
    if (p.id() == null) {
      throw new BadRequestException("TempoEvent id is required");
    }
    boolean removed = doc.getTempoEvents().removeIf(te -> p.id().equals(te.getId()));
    if (!removed) {
      throw new ObjectNotFoundException("TempoEvent not found");
    }
  }

  private void applyUpsertRepeatRule(PieceStructureDocument doc, UpsertRepeatRule p) {
    if (p.startBar() == null || p.endBar() == null || p.repeatCount() == null) {
      throw new BadRequestException("startBar, endBar, and repeatCount are required");
    }
    UUID id = p.id() != null ? p.id() : UUID.randomUUID();
    List<Volta> normalizedVoltas = new ArrayList<>();
    if (p.voltas() != null) {
      for (Volta v : p.voltas()) {
        List<Integer> sortedPasses =
            v.getPasses() != null
                ? new ArrayList<>(v.getPasses().stream().sorted().toList())
                : new ArrayList<>();
        normalizedVoltas.add(
            Volta.builder()
                .id(v.getId() != null ? v.getId() : UUID.randomUUID())
                .passes(sortedPasses)
                .startBar(v.getStartBar())
                .endBar(v.getEndBar())
                .build());
      }
    }
    doc.getRepeatRules().removeIf(rr -> id.equals(rr.getId()));
    doc.getRepeatRules()
        .add(
            RepeatRule.builder()
                .id(id)
                .startBar(p.startBar())
                .endBar(p.endBar())
                .repeatCount(p.repeatCount())
                .voltas(normalizedVoltas)
                .build());
  }

  private void applyRemoveRepeatRule(PieceStructureDocument doc, RemoveRepeatRule p) {
    if (p.id() == null) {
      throw new BadRequestException("RepeatRule id is required");
    }
    boolean removed = doc.getRepeatRules().removeIf(rr -> p.id().equals(rr.getId()));
    if (!removed) {
      throw new ObjectNotFoundException("RepeatRule not found");
    }
  }

  private void applyUpsertPauseRule(PieceStructureDocument doc, UpsertPauseRule p) {
    if (p.afterBar() == null) {
      throw new BadRequestException("afterBar is required");
    }
    UUID id = p.id() != null ? p.id() : UUID.randomUUID();
    doc.getPauseRules().removeIf(pr -> id.equals(pr.getId()));
    doc.getPauseRules()
        .add(PauseRule.builder().id(id).afterBar(p.afterBar()).onPass(p.onPass()).build());
  }

  private void applyRemovePauseRule(PieceStructureDocument doc, RemovePauseRule p) {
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
    for (RepeatRule rr : doc.getRepeatRules()) {
      if (rr.getVoltas() != null) {
        rr.getVoltas().sort(Comparator.comparingInt(Volta::getStartBar));
      }
    }
    doc.getPauseRules()
        .sort(
            Comparator.comparingInt(PauseRule::getAfterBar)
                .thenComparing(pr -> pr.getOnPass() != null ? pr.getOnPass() : Integer.MAX_VALUE));
    doc.getSections().sort(Comparator.comparingInt(VisualSection::getPosition));
  }
}
