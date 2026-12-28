/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.request;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.BpmDisplayUnit;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.TempoCurve;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.TempoEventType;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.Volta;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;

@JsonTypeInfo(
    use = JsonTypeInfo.Id.NAME,
    include = JsonTypeInfo.As.PROPERTY,
    property = "commandType")
@JsonSubTypes({
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.SetTotalBars.class,
      name = "SET_TOTAL_BARS"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.InsertBars.class,
      name = "INSERT_BARS"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.DeleteBars.class,
      name = "DELETE_BARS"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.UpsertSection.class,
      name = "UPSERT_SECTION"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.RemoveSection.class,
      name = "REMOVE_SECTION"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.ReorderSections.class,
      name = "REORDER_SECTIONS"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.UpsertMeterChange.class,
      name = "UPSERT_METER_CHANGE"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.RemoveMeterChange.class,
      name = "REMOVE_METER_CHANGE"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.UpsertTempoEvent.class,
      name = "UPSERT_TEMPO_EVENT"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.RemoveTempoEvent.class,
      name = "REMOVE_TEMPO_EVENT"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.UpsertRepeatRule.class,
      name = "UPSERT_REPEAT_RULE"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.RemoveRepeatRule.class,
      name = "REMOVE_REPEAT_RULE"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.UpsertPauseRule.class,
      name = "UPSERT_PAUSE_RULE"),
  @JsonSubTypes.Type(
      value = PieceStructureCommandRequestDto.RemovePauseRule.class,
      name = "REMOVE_PAUSE_RULE"),
})
public sealed interface PieceStructureCommandRequestDto {

  @NotNull
  @Min(0)
  Integer expectedVersion();

  record SetTotalBars(@NotNull @Min(0) Integer expectedVersion, @NotNull @Min(0) Integer totalBars)
      implements PieceStructureCommandRequestDto {}

  record InsertBars(
      @NotNull @Min(0) Integer expectedVersion,
      @NotNull @Min(1) Integer atBar,
      @NotNull @Min(1) Integer count)
      implements PieceStructureCommandRequestDto {}

  record DeleteBars(
      @NotNull @Min(0) Integer expectedVersion,
      @NotNull @Min(1) Integer atBar,
      @NotNull @Min(1) Integer count)
      implements PieceStructureCommandRequestDto {}

  record UpsertSection(
      @NotNull @Min(0) Integer expectedVersion,
      UUID id,
      Integer position,
      @NotNull String name,
      @NotNull @Min(1) Integer startBar,
      @NotNull @Min(1) Integer endBar,
      UUID scoreSheetId,
      Float posX1,
      Float posY1,
      Float posX2,
      Float posY2)
      implements PieceStructureCommandRequestDto {}

  record RemoveSection(@NotNull @Min(0) Integer expectedVersion, @NotNull UUID id)
      implements PieceStructureCommandRequestDto {}

  record ReorderSections(@NotNull @Min(0) Integer expectedVersion, @NotNull List<UUID> sectionIds)
      implements PieceStructureCommandRequestDto {}

  record UpsertMeterChange(
      @NotNull @Min(0) Integer expectedVersion,
      UUID id,
      @NotNull @Min(1) Integer startBar,
      @NotNull @Min(1) Integer numerator,
      @NotNull @Min(1) Integer denominator,
      String beatPattern,
      BpmDisplayUnit bpmDisplayUnit)
      implements PieceStructureCommandRequestDto {}

  record RemoveMeterChange(@NotNull @Min(0) Integer expectedVersion, @NotNull UUID id)
      implements PieceStructureCommandRequestDto {}

  record UpsertTempoEvent(
      @NotNull @Min(0) Integer expectedVersion,
      UUID id,
      @NotNull TempoEventType type,
      @NotNull @Min(1) Integer startBar,
      @NotNull Double startBeat,
      Integer endBar,
      Double endBeat,
      Double startBpm,
      @NotNull Double targetBpm,
      TempoCurve curve,
      String label)
      implements PieceStructureCommandRequestDto {}

  record RemoveTempoEvent(@NotNull @Min(0) Integer expectedVersion, @NotNull UUID id)
      implements PieceStructureCommandRequestDto {}

  record UpsertRepeatRule(
      @NotNull @Min(0) Integer expectedVersion,
      UUID id,
      @NotNull @Min(1) Integer startBar,
      @NotNull @Min(1) Integer endBar,
      @NotNull @Min(2) Integer repeatCount,
      List<Volta> voltas)
      implements PieceStructureCommandRequestDto {}

  record RemoveRepeatRule(@NotNull @Min(0) Integer expectedVersion, @NotNull UUID id)
      implements PieceStructureCommandRequestDto {}

  record UpsertPauseRule(
      @NotNull @Min(0) Integer expectedVersion,
      UUID id,
      @NotNull @Min(1) Integer afterBar,
      Integer onPass)
      implements PieceStructureCommandRequestDto {}

  record RemovePauseRule(@NotNull @Min(0) Integer expectedVersion, @NotNull UUID id)
      implements PieceStructureCommandRequestDto {}
}
