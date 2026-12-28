/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.config;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/** Configurable safety limits for piece ZIP import/export operations. */
@Component
@ConfigurationProperties(prefix = "app.piece-transfer")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class PieceTransferConfigurationProperties {

  private int maxEntries = 200;
  private long maxTotalUncompressedBytes = 100L * 1024 * 1024;
  private long maxManifestBytes = 5L * 1024 * 1024;
  private long maxSheetBytes = 20L * 1024 * 1024;
}
