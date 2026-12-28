/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.config;

import lombok.Getter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;

/** Configuration properties for piece export metadata and naming. */
@Getter
@Configuration
public class PieceExportConfig {

  @Value("${app.version}")
  private String version;

  @Value("${app.export.tool:sheetmusic-learner by @rafaelurben}")
  private String tool;

  @Value("${app.export.repository:https://github.com/rafaelurben/sheetmusic-learner}")
  private String repository;

  @Value("${app.export.filename-prefix:sheetmusic-learner-}")
  private String filenamePrefix;
}
