/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.config.liquibase;

import ch.rafaelurben.sheetmusiclearner.backend.model.structure.PieceStructureDocument;
import ch.rafaelurben.sheetmusiclearner.backend.utils.LegacySectionsToStructureConverter;
import ch.rafaelurben.sheetmusiclearner.backend.utils.LegacySectionsToStructureConverter.LegacySectionRow;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import liquibase.change.custom.CustomTaskChange;
import liquibase.database.Database;
import liquibase.database.jvm.JdbcConnection;
import liquibase.exception.CustomChangeException;
import liquibase.exception.ValidationErrors;
import liquibase.resource.ResourceAccessor;
import tools.jackson.databind.ObjectMapper;

/**
 * Liquibase custom task that backfills {@code piece_structures} from existing {@code pieces} and
 * {@code sections} rows.
 */
public class PieceStructureBackfillMigration implements CustomTaskChange {

  private final ObjectMapper objectMapper = new ObjectMapper();

  @Override
  public void execute(Database database) throws CustomChangeException {
    JdbcConnection connection = (JdbcConnection) database.getConnection();
    try {
      Map<UUID, List<LegacySectionRow>> sectionsByPieceId = new LinkedHashMap<>();
      Map<UUID, Timestamp[]> timestampsByPieceId = new LinkedHashMap<>();

      try (PreparedStatement stmt =
              connection.prepareStatement(
                  "SELECT id, timestamp_created, timestamp_updated FROM pieces");
          ResultSet rs = stmt.executeQuery()) {
        while (rs.next()) {
          UUID pieceId = UUID.fromString(rs.getString("id"));
          sectionsByPieceId.put(pieceId, new ArrayList<>());
          timestampsByPieceId.put(
              pieceId,
              new Timestamp[] {
                rs.getTimestamp("timestamp_created"), rs.getTimestamp("timestamp_updated")
              });
        }
      }

      try (PreparedStatement stmt =
              connection.prepareStatement(
                  "SELECT id, piece_id, positions, name, time_signature_numerator,"
                      + " time_signature_denominator, bar_count, bpm, repeat_count,"
                      + " pause_after_section, score_sheet_id, pos_x1, pos_y1, pos_x2, pos_y2"
                      + " FROM sections ORDER BY piece_id, positions ASC");
          ResultSet rs = stmt.executeQuery()) {
        while (rs.next()) {
          UUID pieceId = UUID.fromString(rs.getString("piece_id"));
          List<LegacySectionRow> list = sectionsByPieceId.get(pieceId);
          if (list == null) {
            continue;
          }
          String scoreSheetStr = rs.getString("score_sheet_id");
          list.add(
              new LegacySectionRow(
                  UUID.fromString(rs.getString("id")),
                  rs.getInt("positions"),
                  rs.getString("name"),
                  getNullableInteger(rs, "time_signature_numerator"),
                  getNullableInteger(rs, "time_signature_denominator"),
                  getNullableInteger(rs, "bar_count"),
                  getNullableInteger(rs, "bpm"),
                  getNullableInteger(rs, "repeat_count"),
                  getNullableBoolean(rs, "pause_after_section"),
                  scoreSheetStr != null ? UUID.fromString(scoreSheetStr) : null,
                  getNullableFloat(rs, "pos_x1"),
                  getNullableFloat(rs, "pos_y1"),
                  getNullableFloat(rs, "pos_x2"),
                  getNullableFloat(rs, "pos_y2")));
        }
      }

      try (PreparedStatement insertStmt =
          connection.prepareStatement(
              "INSERT INTO piece_structures"
                  + " (piece_id, version, structure, timestamp_created, timestamp_updated)"
                  + " VALUES (?, 0, CAST(? AS jsonb), ?, ?)")) {
        for (Map.Entry<UUID, List<LegacySectionRow>> entry : sectionsByPieceId.entrySet()) {
          UUID pieceId = entry.getKey();
          PieceStructureDocument doc = LegacySectionsToStructureConverter.convert(entry.getValue());
          String json = objectMapper.writeValueAsString(doc);
          Timestamp[] timestamps = timestampsByPieceId.get(pieceId);

          insertStmt.setObject(1, pieceId);
          insertStmt.setString(2, json);
          insertStmt.setTimestamp(3, timestamps[0]);
          insertStmt.setTimestamp(4, timestamps[1]);
          insertStmt.addBatch();
        }
        insertStmt.executeBatch();
      }
    } catch (Exception e) {
      throw new CustomChangeException("Failed to backfill piece_structures from sections", e);
    }
  }

  private static Integer getNullableInteger(ResultSet rs, String column) throws SQLException {
    Object value = rs.getObject(column);
    return value instanceof Number n ? n.intValue() : null;
  }

  private static Float getNullableFloat(ResultSet rs, String column) throws SQLException {
    Object value = rs.getObject(column);
    return value instanceof Number n ? n.floatValue() : null;
  }

  private static Boolean getNullableBoolean(ResultSet rs, String column) throws SQLException {
    Object value = rs.getObject(column);
    return value instanceof Boolean b ? b : null;
  }

  @Override
  public String getConfirmationMessage() {
    return "Backfilled piece_structures from legacy sections";
  }

  @Override
  public void setUp() {}

  @Override
  public void setFileOpener(ResourceAccessor resourceAccessor) {}

  @Override
  public ValidationErrors validate(Database database) {
    return new ValidationErrors();
  }
}
