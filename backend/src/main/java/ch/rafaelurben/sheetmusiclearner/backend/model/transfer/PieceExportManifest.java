/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.model.transfer;

import ch.rafaelurben.sheetmusiclearner.backend.model.structure.PieceStructureDocument;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Portable JSON manifest stored as {@code manifest.json} inside a piece ZIP export archive. */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PieceExportManifest {

  public static final int CURRENT_EXPORT_FORMAT_VERSION = 1;

  @Builder.Default private int exportFormatVersion = CURRENT_EXPORT_FORMAT_VERSION;
  private Instant exportedAt;
  private ExportInfos exportInfos;
  private PieceMetadataExport piece;

  @Builder.Default private List<ScoreSheetExport> scoreSheets = new ArrayList<>();

  @Builder.Default private PieceStructureDocument structure = PieceStructureDocument.empty();

  @Data
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class ExportInfos {
    private String tool;
    private String repository;
    private String instance;
    private String version;
  }

  @Data
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class PieceMetadataExport {
    private String title;
    private String composer;
    private String year;
    private String description;
    private String difficulty;
    private String bpmRange;
  }

  @Data
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class ScoreSheetExport {
    private UUID id;
    private Integer position;
    private String title;
    private String file;
  }
}
