/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.*;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ErrorCode;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.InsufficientPermissionException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralPieceNowAvailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.model.*;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.*;
import ch.rafaelurben.sheetmusiclearner.backend.model.transfer.PieceExportManifest;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PermissionRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PieceRepository;
import ch.rafaelurben.sheetmusiclearner.backend.repository.UserRepository;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.BaseSpringBootTest;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.TestUsers;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import tools.jackson.databind.ObjectMapper;

class PieceTransferServiceTest extends BaseSpringBootTest {

  private static final byte[] PNG_BYTES_1 =
      new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3, 4};
  private static final byte[] PNG_BYTES_2 =
      new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 5, 6, 7, 8};

  @Autowired private PieceTransferService pieceTransferService;
  @Autowired private PieceRepository pieceRepository;
  @Autowired private PermissionRepository permissionRepository;
  @Autowired private UserRepository userRepository;
  @Autowired private ObjectMapper objectMapper;

  @MockitoBean private S3Service s3Service;

  @Test
  void testExportAndImportRoundTrip() {
    User owner = persistUser();
    User importer = persistUser();

    Piece original = persistFullPiece(owner);
    UUID sheet1Id = original.getScoreSheets().get(0).getId();
    UUID sheet2Id = original.getScoreSheets().get(1).getId();

    when(s3Service.downloadFile(original.getScoreSheets().get(0).getS3Key()))
        .thenReturn(PNG_BYTES_1);
    when(s3Service.downloadFile(original.getScoreSheets().get(1).getS3Key()))
        .thenReturn(PNG_BYTES_2);

    PieceTransferService.PieceExportResult exported;
    MockHttpServletRequest mockRequest = new MockHttpServletRequest();
    mockRequest.addHeader("X-Forwarded-Host", "sheetmusic.example.org");
    RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(mockRequest));
    try {
      exported = pieceTransferService.exportPiece(owner, original.getId());
    } finally {
      RequestContextHolder.resetRequestAttributes();
    }
    assertEquals("sheetmusic-learner-moonlight-sonata.zip", exported.filename());
    assertTrue(exported.content().length > 0);

    // Verify informational exportInfos in manifest.json
    PieceExportManifest exportedManifest = readManifestFromZip(exported.content());
    assertNotNull(exportedManifest.getExportInfos());
    assertEquals("sheetmusic-learner by @rafaelurben", exportedManifest.getExportInfos().getTool());
    assertEquals(
        "https://github.com/rafaelurben/sheetmusic-learner",
        exportedManifest.getExportInfos().getRepository());
    assertEquals("sheetmusic.example.org", exportedManifest.getExportInfos().getInstance());
    assertNotNull(exportedManifest.getExportInfos().getVersion());
    assertFalse(exportedManifest.getExportInfos().getVersion().isBlank());

    Map<String, byte[]> uploadedFiles = new LinkedHashMap<>();
    when(s3Service.uploadFile(anyString(), eq("image/png"), any(byte[].class)))
        .thenAnswer(
            inv -> {
              String key = inv.getArgument(0);
              byte[] bytes = inv.getArgument(2);
              uploadedFiles.put(key, bytes);
              return "https://s3.example.test/" + key;
            });

    MockMultipartFile zipUpload =
        new MockMultipartFile("file", exported.filename(), "application/zip", exported.content());
    PieceDto imported = pieceTransferService.importPiece(importer, zipUpload);

    // Verify metadata and isolation
    assertNotEquals(original.getId(), imported.getId());
    assertEquals("Moonlight Sonata", imported.getTitle());
    assertEquals("Beethoven", imported.getComposer());
    assertEquals("1801", imported.getYear());
    assertEquals("Piano Sonata", imported.getDescription());
    assertEquals("Intermediate", imported.getDifficulty());
    assertEquals("60-72", imported.getBpmRange());
    assertFalse(imported.getIsPublic());
    assertFalse(imported.getIsDiscoverable());

    // Sole OWNER is importer
    assertEquals(1, imported.getPermissions().size());
    assertEquals(importer.getId(), imported.getPermissions().getFirst().getUser().getId());
    assertEquals(PermissionType.OWNER, imported.getPermissions().getFirst().getPermissionType());

    // Score sheets re-uploaded with new IDs and identical PNG bytes
    assertEquals(2, imported.getScoreSheets().size());
    UUID newSheet1Id = imported.getScoreSheets().get(0).getId();
    UUID newSheet2Id = imported.getScoreSheets().get(1).getId();
    assertNotEquals(sheet1Id, newSheet1Id);
    assertNotEquals(sheet2Id, newSheet2Id);
    assertEquals("Page 1", imported.getScoreSheets().get(0).getTitle());
    assertEquals("Page 2", imported.getScoreSheets().get(1).getTitle());
    assertEquals(2, uploadedFiles.size());
    List<byte[]> uploadedValues = new ArrayList<>(uploadedFiles.values());
    assertArrayEquals(PNG_BYTES_1, uploadedValues.get(0));
    assertArrayEquals(PNG_BYTES_2, uploadedValues.get(1));

    // Structure preserved with fresh IDs and remapped scoreSheetIds
    PieceStructureDto structure = imported.getStructure();
    assertEquals(8, structure.getTotalBars());
    assertEquals(1, structure.getMeterChanges().size());
    assertEquals("Bxxx", structure.getMeterChanges().getFirst().getBeatPattern());
    assertEquals(2, structure.getTempoEvents().size());
    assertEquals(1, structure.getRepeatRules().size());
    assertEquals(1, structure.getRepeatRules().getFirst().getVoltas().size());
    assertEquals(1, structure.getPauseRules().size());
    assertEquals(3, structure.getSections().size());
    assertEquals(newSheet1Id, structure.getSections().get(0).getScoreSheetId());
    assertEquals(newSheet2Id, structure.getSections().get(1).getScoreSheetId());
    assertNull(structure.getSections().get(2).getScoreSheetId());

    // Creator receives GeneralPieceNowAvailableEvent on user queue
    getMessageAsserter()
        .assertSendToUser(
            importer.getId(),
            GeneralPieceNowAvailableEvent.class,
            event -> {
              assertEquals(imported.getId(), event.piece().getId());
              assertEquals(PermissionType.OWNER, event.piece().getUserPermissionType());
            });
  }

  @Test
  void testExportPermissionsOnlyAllowOwnerAndEditor() {
    User owner = persistUser();
    User editor = persistUser();
    User reader = persistUser();
    User outsider = persistUser();

    Piece piece = persistFullPiece(owner);
    piece.setIsPublic(true);
    pieceRepository.saveAndFlush(piece);
    persistPermission(piece, editor, PermissionType.EDITOR);
    persistPermission(piece, reader, PermissionType.READER);

    when(s3Service.downloadFile(anyString())).thenReturn(PNG_BYTES_1);

    assertNotNull(pieceTransferService.exportPiece(owner, piece.getId()));
    assertNotNull(pieceTransferService.exportPiece(editor, piece.getId()));

    assertThrows(
        InsufficientPermissionException.class,
        () -> pieceTransferService.exportPiece(reader, piece.getId()));
    assertThrows(
        InsufficientPermissionException.class,
        () -> pieceTransferService.exportPiece(outsider, piece.getId()));
    assertThrows(
        ObjectNotFoundException.class,
        () -> pieceTransferService.exportPiece(owner, UUID.randomUUID()));
  }

  @Test
  void testImportValidationFailures() throws IOException {
    User user = persistUser();

    // Empty file
    MockMultipartFile empty =
        new MockMultipartFile("file", "empty.zip", "application/zip", new byte[0]);
    BadRequestException exEmpty =
        assertThrows(
            BadRequestException.class, () -> pieceTransferService.importPiece(user, empty));
    assertEquals(ErrorCode.PIECE_IMPORT_EMPTY_FILE, exEmpty.getErrorCode());

    // Not a ZIP
    MockMultipartFile notZip =
        new MockMultipartFile("file", "bad.zip", "application/zip", "hello world".getBytes());
    BadRequestException exNotZip =
        assertThrows(
            BadRequestException.class, () -> pieceTransferService.importPiece(user, notZip));
    assertEquals(ErrorCode.PIECE_IMPORT_INVALID_ZIP, exNotZip.getErrorCode());

    // Missing manifest
    MockMultipartFile noManifest = zipFile(Map.of("sheets/000.png", PNG_BYTES_1));
    BadRequestException exNoManifest =
        assertThrows(
            BadRequestException.class, () -> pieceTransferService.importPiece(user, noManifest));
    assertEquals(ErrorCode.PIECE_IMPORT_MISSING_MANIFEST, exNoManifest.getErrorCode());

    // Path traversal
    MockMultipartFile traversal = zipFile(Map.of("../evil.png", PNG_BYTES_1));
    BadRequestException exTraversal =
        assertThrows(
            BadRequestException.class, () -> pieceTransferService.importPiece(user, traversal));
    assertEquals(ErrorCode.PIECE_IMPORT_INVALID_ZIP, exTraversal.getErrorCode());

    // Unsupported format version
    PieceExportManifest badVersionManifest =
        PieceExportManifest.builder()
            .exportFormatVersion(99)
            .piece(PieceExportManifest.PieceMetadataExport.builder().title("Test").build())
            .build();
    MockMultipartFile badVersion =
        zipFile(Map.of("manifest.json", objectMapper.writeValueAsBytes(badVersionManifest)));
    BadRequestException exVersion =
        assertThrows(
            BadRequestException.class, () -> pieceTransferService.importPiece(user, badVersion));
    assertEquals(ErrorCode.PIECE_IMPORT_UNSUPPORTED_VERSION, exVersion.getErrorCode());

    // Missing referenced score sheet
    PieceExportManifest missingSheetManifest =
        PieceExportManifest.builder()
            .exportFormatVersion(1)
            .piece(PieceExportManifest.PieceMetadataExport.builder().title("Test").build())
            .scoreSheets(
                List.of(
                    PieceExportManifest.ScoreSheetExport.builder()
                        .position(0)
                        .title("Page 1")
                        .file("sheets/000.png")
                        .build()))
            .build();
    MockMultipartFile missingSheet =
        zipFile(Map.of("manifest.json", objectMapper.writeValueAsBytes(missingSheetManifest)));
    BadRequestException exMissingSheet =
        assertThrows(
            BadRequestException.class, () -> pieceTransferService.importPiece(user, missingSheet));
    assertEquals(ErrorCode.PIECE_IMPORT_MISSING_SCORESHEET, exMissingSheet.getErrorCode());

    // Non-PNG bytes
    MockMultipartFile nonPng =
        zipFile(
            Map.of(
                "manifest.json",
                objectMapper.writeValueAsBytes(missingSheetManifest),
                "sheets/000.png",
                "not a png".getBytes()));
    BadRequestException exNonPng =
        assertThrows(
            BadRequestException.class, () -> pieceTransferService.importPiece(user, nonPng));
    assertEquals(ErrorCode.PIECE_IMPORT_INVALID_PNG, exNonPng.getErrorCode());

    verify(s3Service, never()).uploadFile(anyString(), anyString(), any(byte[].class));
  }

  @Test
  void testImportCleansUpUploadedS3ObjectsOnFailure() throws IOException {
    User user = persistUser();

    PieceExportManifest manifest =
        PieceExportManifest.builder()
            .exportFormatVersion(1)
            .piece(PieceExportManifest.PieceMetadataExport.builder().title("Rollback Test").build())
            .scoreSheets(
                List.of(
                    PieceExportManifest.ScoreSheetExport.builder()
                        .id(UUID.randomUUID())
                        .position(0)
                        .title("Page 1")
                        .file("sheets/000.png")
                        .build(),
                    PieceExportManifest.ScoreSheetExport.builder()
                        .id(UUID.randomUUID())
                        .position(1)
                        .title("Page 2")
                        .file("sheets/001.png")
                        .build()))
            .structure(PieceStructureDocument.empty())
            .build();

    MockMultipartFile archive =
        zipFile(
            Map.of(
                "manifest.json",
                objectMapper.writeValueAsBytes(manifest),
                "sheets/000.png",
                PNG_BYTES_1,
                "sheets/001.png",
                PNG_BYTES_2));

    List<String> uploadedKeys = new ArrayList<>();
    when(s3Service.uploadFile(anyString(), eq("image/png"), any(byte[].class)))
        .thenAnswer(
            inv -> {
              String key = inv.getArgument(0);
              if (uploadedKeys.isEmpty()) {
                uploadedKeys.add(key);
                return "https://s3.example.test/" + key;
              }
              throw new RuntimeException("Simulated S3 failure");
            });

    assertThrows(RuntimeException.class, () -> pieceTransferService.importPiece(user, archive));
    assertEquals(1, uploadedKeys.size());
    verify(s3Service).deleteFile(uploadedKeys.getFirst());
  }

  private PieceExportManifest readManifestFromZip(byte[] zipBytes) {
    try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(zipBytes))) {
      ZipEntry entry;
      while ((entry = zis.getNextEntry()) != null) {
        if ("manifest.json".equals(entry.getName())) {
          return objectMapper.readValue(zis.readAllBytes(), PieceExportManifest.class);
        }
      }
      fail("manifest.json not found in exported ZIP");
      return null;
    } catch (IOException e) {
      throw new RuntimeException(e);
    }
  }

  private MockMultipartFile zipFile(Map<String, byte[]> entries) throws IOException {
    ByteArrayOutputStream baos = new ByteArrayOutputStream();
    try (ZipOutputStream zos = new ZipOutputStream(baos)) {
      for (Map.Entry<String, byte[]> entry : entries.entrySet()) {
        zos.putNextEntry(new ZipEntry(entry.getKey()));
        zos.write(entry.getValue());
        zos.closeEntry();
      }
    }
    return new MockMultipartFile("file", "archive.zip", "application/zip", baos.toByteArray());
  }

  private User persistUser() {
    User user = TestUsers.createUser(UUID.randomUUID());
    return userRepository.saveAndFlush(user);
  }

  private void persistPermission(Piece piece, User user, PermissionType permissionType) {
    permissionRepository.saveAndFlush(
        PiecePermission.builder().piece(piece).user(user).permissionType(permissionType).build());
  }

  private Piece persistFullPiece(User owner) {
    Piece piece =
        Piece.builder()
            .title("Moonlight Sonata")
            .composer("Beethoven")
            .year("1801")
            .description("Piano Sonata")
            .difficulty("Intermediate")
            .bpmRange("60-72")
            .isPublic(false)
            .isDiscoverable(false)
            .scoreSheets(new ArrayList<>())
            .permissions(new ArrayList<>())
            .build();

    piece.getPermissions().add(piece.createPermission(owner, PermissionType.OWNER));
    piece.setStructure(PieceStructure.emptyFor(piece));
    piece
        .getScoreSheets()
        .add(
            ScoreSheet.builder()
                .piece(piece)
                .position(0)
                .title("Page 1")
                .s3Key("pieces/orig/sheets/1.png")
                .imageUrl("https://s3.example.test/1.png")
                .build());
    piece
        .getScoreSheets()
        .add(
            ScoreSheet.builder()
                .piece(piece)
                .position(1)
                .title("Page 2")
                .s3Key("pieces/orig/sheets/2.png")
                .imageUrl("https://s3.example.test/2.png")
                .build());

    piece = pieceRepository.saveAndFlush(piece);

    UUID sheet1Id = piece.getScoreSheets().get(0).getId();
    UUID sheet2Id = piece.getScoreSheets().get(1).getId();

    PieceStructureDocument doc =
        PieceStructureDocument.builder()
            .schemaVersion(PieceStructureDocument.CURRENT_SCHEMA_VERSION)
            .totalBars(8)
            .meterChanges(
                new ArrayList<>(
                    List.of(
                        MeterChange.builder()
                            .id(UUID.randomUUID())
                            .startBar(1)
                            .numerator(4)
                            .denominator(4)
                            .beatPattern("Bxxx")
                            .build())))
            .tempoEvents(
                new ArrayList<>(
                    List.of(
                        TempoEvent.builder()
                            .id(UUID.randomUUID())
                            .type(TempoEventType.SET)
                            .startBar(1)
                            .startBeat(1.0)
                            .targetBpm(60.0)
                            .build(),
                        TempoEvent.builder()
                            .id(UUID.randomUUID())
                            .type(TempoEventType.RAMP)
                            .startBar(5)
                            .startBeat(1.0)
                            .endBar(8)
                            .endBeat(1.0)
                            .targetBpm(72.0)
                            .curve(TempoCurve.LINEAR)
                            .build())))
            .repeatRules(
                new ArrayList<>(
                    List.of(
                        RepeatRule.builder()
                            .id(UUID.randomUUID())
                            .startBar(1)
                            .endBar(4)
                            .repeatCount(2)
                            .voltas(
                                new ArrayList<>(
                                    List.of(
                                        Volta.builder()
                                            .id(UUID.randomUUID())
                                            .passes(new ArrayList<>(List.of(1)))
                                            .startBar(4)
                                            .endBar(4)
                                            .build())))
                            .build())))
            .pauseRules(
                new ArrayList<>(
                    List.of(
                        PauseRule.builder().id(UUID.randomUUID()).afterBar(4).onPass(1).build())))
            .sections(
                new ArrayList<>(
                    List.of(
                        VisualSection.builder()
                            .id(UUID.randomUUID())
                            .position(0)
                            .name("Intro")
                            .startBar(1)
                            .endBar(4)
                            .scoreSheetId(sheet1Id)
                            .posX1(0.1f)
                            .posY1(0.1f)
                            .posX2(0.9f)
                            .posY2(0.4f)
                            .build(),
                        VisualSection.builder()
                            .id(UUID.randomUUID())
                            .position(1)
                            .name("Theme")
                            .startBar(5)
                            .endBar(8)
                            .scoreSheetId(sheet2Id)
                            .posX1(0.1f)
                            .posY1(0.5f)
                            .posX2(0.9f)
                            .posY2(0.9f)
                            .build(),
                        VisualSection.builder()
                            .id(UUID.randomUUID())
                            .position(2)
                            .name("Unlinked")
                            .startBar(7)
                            .endBar(8)
                            .scoreSheetId(null)
                            .posX1(0f)
                            .posY1(0f)
                            .posX2(1f)
                            .posY2(1f)
                            .build())))
            .build();

    piece.getStructure().setStructure(doc);
    return pieceRepository.saveAndFlush(piece);
  }
}
