/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.mapper;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.*;
import ch.rafaelurben.sheetmusiclearner.backend.model.PieceStructure;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.*;
import java.util.List;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingConstants;
import org.mapstruct.NullValueMappingStrategy;
import org.mapstruct.ReportingPolicy;

@Mapper(
    componentModel = MappingConstants.ComponentModel.SPRING,
    nullValueMappingStrategy = NullValueMappingStrategy.RETURN_DEFAULT,
    unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface PieceStructureMapper {

  @Mapping(
      target = "version",
      expression =
          "java(pieceStructure != null && pieceStructure.getVersion() != null ?"
              + " pieceStructure.getVersion() : 0)")
  @Mapping(target = "schemaVersion", source = "structure.schemaVersion")
  @Mapping(target = "totalBars", source = "structure.totalBars")
  @Mapping(target = "meterChanges", source = "structure.meterChanges")
  @Mapping(target = "tempoEvents", source = "structure.tempoEvents")
  @Mapping(target = "repeatRules", source = "structure.repeatRules")
  @Mapping(target = "pauseRules", source = "structure.pauseRules")
  @Mapping(target = "sections", source = "structure.sections")
  PieceStructureDto toDto(PieceStructure pieceStructure);

  MeterChangeDto toMeterChangeDto(MeterChange meterChange);

  TempoEventDto toTempoEventDto(TempoEvent tempoEvent);

  VoltaDto toVoltaDto(Volta volta);

  RepeatRuleDto toRepeatRuleDto(RepeatRule repeatRule);

  PauseRuleDto toPauseRuleDto(PauseRule pauseRule);

  SectionDto toSectionDto(VisualSection section);

  List<MeterChangeDto> toMeterChangeDtoList(List<MeterChange> meterChanges);

  List<TempoEventDto> toTempoEventDtoList(List<TempoEvent> tempoEvents);

  List<VoltaDto> toVoltaDtoList(List<Volta> voltas);

  List<RepeatRuleDto> toRepeatRuleDtoList(List<RepeatRule> repeatRules);

  List<PauseRuleDto> toPauseRuleDtoList(List<PauseRule> pauseRules);

  List<SectionDto> toSectionDtoList(List<VisualSection> sections);
}
