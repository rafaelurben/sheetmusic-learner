/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.config;

import static org.junit.jupiter.api.Assertions.*;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.FrontendConfigDto;
import ch.rafaelurben.sheetmusiclearner.backend.io.sync.controller.PublicController;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.BaseSpringBootTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class FrontendConfigTest extends BaseSpringBootTest {

  @Autowired private PublicController publicController;
  @Autowired private FrontendConfig frontendConfig;

  @Test
  void testGetFrontendConfigIncludesBackendVersion() {
    FrontendConfigDto dto = publicController.getFrontendConfig();

    assertNotNull(dto.getBackendVersion());
    assertFalse(dto.getBackendVersion().isBlank());
    assertEquals(frontendConfig.getAppVersion(), dto.getBackendVersion());
    assertFalse(dto.getBackendVersion().contains("@"));
    assertTrue(
        dto.getBackendVersion().matches("^\\d+\\.\\d+\\.\\d+(-SNAPSHOT)?$"),
        () -> "Unexpected backend version format: " + dto.getBackendVersion());
  }
}
