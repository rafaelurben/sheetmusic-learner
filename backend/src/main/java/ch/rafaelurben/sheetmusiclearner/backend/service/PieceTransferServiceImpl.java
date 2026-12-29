/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.service;

import static org.hibernate.Hibernate.initialize;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceDto;
import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PieceMetadataDto;
import ch.rafaelurben.sheetmusiclearner.backend.config.PieceExportConfig;
import ch.rafaelurben.sheetmusiclearner.backend.config.PieceTransferConfigurationProperties;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.BadRequestException;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ErrorCode;
import ch.rafaelurben.sheetmusiclearner.backend.exceptions.ObjectNotFoundException;
import ch.rafaelurben.sheetmusiclearner.backend.io.async.dto.event.GeneralPieceNowAvailableEvent;
import ch.rafaelurben.sheetmusiclearner.backend.io.mapper.PieceMapper;
import ch.rafaelurben.sheetmusiclearner.backend.model.Piece;
import ch.rafaelurben.sheetmusiclearner.backend.model.PieceStructure;
import ch.rafaelurben.sheetmusiclearner.backend.model.ScoreSheet;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.model.structure.*;
import ch.rafaelurben.sheetmusiclearner.backend.model.transfer.PieceExportManifest;
import ch.rafaelurben.sheetmusiclearner.backend.repository.PieceRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.text.Normalizer;
import java.time.Instant;
import java.util.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
@Slf4j
public class PieceTransferServiceImpl implements PieceTransferService {

  private static final String MANIFEST_ENTRY = "manifest.json";
  private static final String PNG_MEDIA_TYPE = "image/png";
  private static final byte[] PNG_SIGNATURE =
      new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};

  private final PieceRepository pieceRepository;
  private final PermissionService permissionService;
  private final PieceMapper pieceMapper;
  private final PieceStructureValidator pieceStructureValidator;
  private final S3Service s3Service;
  private final ObjectMapper objectMapper;
  private final PieceTransferConfigurationProperties transferProperties;
  private final PieceExportConfig pieceExportConfig;

  private record PreparedStructure(
      PieceStructureDocument document, List<UUID> placeholderSheetIds) {}

  @Override
  @Transactional(readOnly = true)
  public PieceExportResult exportPiece(final User user, final UUID pieceId) {
    Piece piece =
        pieceRepository
            .findById(pieceId)
            .orElseThrow(() -> new ObjectNotFoundException("Piece not found"));

    permissionService.ensurePermission(
        piece, user, EnumSet.of(PermissionType.OWNER, PermissionType.EDITOR));

    initialize(piece.getScoreSheets());
    List<ScoreSheet> sortedSheets =
        piece.getScoreSheets() == null
            ? List.of()
            : piece.getScoreSheets().stream()
                .sorted(Comparator.comparingInt(ScoreSheet::getPosition))
                .toList();

    List<PieceExportManifest.ScoreSheetExport> sheetExports = new ArrayList<>();
    Map<String, byte[]> sheetFiles = new LinkedHashMap<>();

    for (int i = 0; i < sortedSheets.size(); i++) {
      ScoreSheet sheet = sortedSheets.get(i);
      String entryName = String.format("sheets/%03d.png", i);
      sheetExports.add(
          PieceExportManifest.ScoreSheetExport.builder()
              .id(sheet.getId())
              .position(i)
              .title(sheet.getTitle())
              .file(entryName)
              .build());
      sheetFiles.put(entryName, s3Service.downloadFile(sheet.getS3Key()));
    }

    PieceStructureDocument structureDoc =
        piece.getStructure() != null && piece.getStructure().getStructure() != null
            ? piece.getStructure().getStructure().copy()
            : PieceStructureDocument.empty();

    PieceExportManifest manifest =
        PieceExportManifest.builder()
            .exportFormatVersion(PieceExportManifest.CURRENT_EXPORT_FORMAT_VERSION)
            .exportedAt(Instant.now())
            .exportInfos(
                PieceExportManifest.ExportInfos.builder()
                    .tool(pieceExportConfig.getTool())
                    .repository(pieceExportConfig.getRepository())
                    .instance(resolveInstanceHost())
                    .version(pieceExportConfig.getVersion())
                    .build())
            .piece(
                PieceExportManifest.PieceMetadataExport.builder()
                    .title(piece.getTitle())
                    .composer(piece.getComposer())
                    .year(piece.getYear())
                    .description(piece.getDescription())
                    .difficulty(piece.getDifficulty())
                    .bpmRange(piece.getBpmRange())
                    .build())
            .scoreSheets(sheetExports)
            .structure(structureDoc)
            .build();

    byte[] zipBytes = writeZipArchive(manifest, sheetFiles);
    String filename =
        pieceExportConfig.getFilenamePrefix() + sanitizeFilename(piece.getTitle()) + ".zip";
    return new PieceExportResult(filename, zipBytes);
  }

  @Override
  @Transactional
  public PieceDto importPiece(final User user, final MultipartFile file) {
    if (file == null || file.isEmpty()) {
      throw new BadRequestException(
          ErrorCode.PIECE_IMPORT_EMPTY_FILE, "Import file must not be empty");
    }

    byte[] zipBytes;
    try {
      zipBytes = file.getBytes();
    } catch (IOException e) {
      throw new BadRequestException(
          ErrorCode.PIECE_IMPORT_INVALID_ZIP, "Failed to read uploaded archive");
    }

    if (!hasZipSignature(zipBytes)) {
      throw new BadRequestException(
          ErrorCode.PIECE_IMPORT_INVALID_ZIP, "Uploaded file is not a valid ZIP archive");
    }

    Map<String, byte[]> entries = extractZipSafely(zipBytes);
    byte[] manifestBytes = entries.get(MANIFEST_ENTRY);
    if (manifestBytes == null) {
      throw new BadRequestException(
          ErrorCode.PIECE_IMPORT_MISSING_MANIFEST, "Archive is missing manifest.json");
    }

    PieceExportManifest manifest = parseManifest(manifestBytes);
    validateManifest(manifest, entries);

    List<PieceExportManifest.ScoreSheetExport> sortedSheetExports =
        manifest.getScoreSheets() == null
            ? List.of()
            : manifest.getScoreSheets().stream()
                .sorted(Comparator.comparingInt(PieceExportManifest.ScoreSheetExport::getPosition))
                .toList();

    // Pre-validate structure with fresh IDs before uploading anything to S3
    PreparedStructure prepared =
        prepareStructureWithNewIds(manifest.getStructure(), sortedSheetExports);

    PieceExportManifest.PieceMetadataExport metadata = manifest.getPiece();
    Piece piece =
        Piece.builder()
            .id(UUID.randomUUID())
            .title(metadata.getTitle().trim())
            .composer(nullToEmpty(metadata.getComposer()).trim())
            .year(nullToEmpty(metadata.getYear()).trim())
            .description(nullToEmpty(metadata.getDescription()).trim())
            .difficulty(nullToEmpty(metadata.getDifficulty()).trim())
            .bpmRange(
                metadata.getBpmRange() != null && !metadata.getBpmRange().isBlank()
                    ? metadata.getBpmRange().trim()
                    : null)
            .isPublic(false)
            .isDiscoverable(false)
            .scoreSheets(new ArrayList<>())
            .permissions(new ArrayList<>())
            .build();

    permissionService.initializeOwnerPermission(piece, user);
    piece.setStructure(PieceStructure.emptyFor(piece));

    List<String> uploadedS3Keys = new ArrayList<>();
    try {
      for (int i = 0; i < sortedSheetExports.size(); i++) {
        PieceExportManifest.ScoreSheetExport sheetExport = sortedSheetExports.get(i);
        byte[] pngBytes = entries.get(sheetExport.getFile());
        String s3Key = String.format("pieces/%s/sheets/%s.png", piece.getId(), UUID.randomUUID());
        String imageUrl = s3Service.uploadFile(s3Key, PNG_MEDIA_TYPE, pngBytes);
        uploadedS3Keys.add(s3Key);

        piece
            .getScoreSheets()
            .add(
                ScoreSheet.builder()
                    .piece(piece)
                    .position(i)
                    .title(sheetExport.getTitle().trim())
                    .s3Key(s3Key)
                    .imageUrl(imageUrl)
                    .build());
      }

      piece = pieceRepository.saveAndFlush(piece);

      // Remap section scoreSheetIds from placeholder UUIDs to the real persisted ScoreSheet UUIDs
      List<ScoreSheet> persistedSheets =
          piece.getScoreSheets().stream()
              .sorted(Comparator.comparingInt(ScoreSheet::getPosition))
              .toList();
      Map<UUID, UUID> placeholderToPersisted = new HashMap<>();
      Set<UUID> persistedIds = new HashSet<>();
      for (int i = 0; i < sortedSheetExports.size(); i++) {
        UUID placeholderId = prepared.placeholderSheetIds().get(i);
        UUID persistedId = persistedSheets.get(i).getId();
        placeholderToPersisted.put(placeholderId, persistedId);
        persistedIds.add(persistedId);
      }

      PieceStructureDocument finalStructure = prepared.document();
      finalStructure.remapScoreSheetIds(placeholderToPersisted);
      pieceStructureValidator.validate(finalStructure, persistedIds);

      piece.getStructure().setStructure(finalStructure);
      piece = pieceRepository.saveAndFlush(piece);
    } catch (RuntimeException e) {
      cleanupUploadedS3Keys(uploadedS3Keys);
      throw e;
    }

    PieceMetadataDto pieceMetadataDto = pieceMapper.toMetadataDto(piece);
    PieceMetadataDto creatorPieceMetadataDto =
        pieceMapper.toMetadataDto(piece, PermissionType.OWNER);
    permissionService.notifyCreated(
        piece,
        user.getId(),
        new GeneralPieceNowAvailableEvent(pieceMetadataDto).asDto(),
        new GeneralPieceNowAvailableEvent(creatorPieceMetadataDto).asDto());

    return pieceMapper.toDto(piece);
  }

  private byte[] writeZipArchive(PieceExportManifest manifest, Map<String, byte[]> sheetFiles) {
    try (ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ZipOutputStream zos = new ZipOutputStream(baos)) {

      byte[] manifestJson =
          objectMapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(manifest);
      zos.putNextEntry(new ZipEntry(MANIFEST_ENTRY));
      zos.write(manifestJson);
      zos.closeEntry();

      for (Map.Entry<String, byte[]> entry : sheetFiles.entrySet()) {
        zos.putNextEntry(new ZipEntry(entry.getKey()));
        zos.write(entry.getValue());
        zos.closeEntry();
      }

      zos.finish();
      return baos.toByteArray();
    } catch (IOException | JacksonException e) {
      throw new IllegalStateException("Failed to build piece export archive", e);
    }
  }

  private Map<String, byte[]> extractZipSafely(byte[] zipBytes) {
    Map<String, byte[]> entries = new LinkedHashMap<>();
    int entryCount = 0;
    long totalUncompressed = 0L;
    byte[] buffer = new byte[8192];

    try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(zipBytes))) {
      ZipEntry entry;
      while ((entry = zis.getNextEntry()) != null) {
        String name = entry.getName();
        if (entry.isDirectory()) {
          zis.closeEntry();
          continue;
        }

        validateEntryPath(name);
        if (entries.containsKey(name)) {
          throw new BadRequestException(
              ErrorCode.PIECE_IMPORT_INVALID_ZIP, "Duplicate archive entry: " + name);
        }

        entryCount++;
        if (entryCount > transferProperties.getMaxEntries()) {
          throw new BadRequestException(
              ErrorCode.PIECE_IMPORT_SIZE_LIMIT_EXCEEDED,
              "Archive exceeds maximum allowed entry count");
        }

        long maxEntryBytes =
            MANIFEST_ENTRY.equals(name)
                ? transferProperties.getMaxManifestBytes()
                : transferProperties.getMaxSheetBytes();

        ByteArrayOutputStream entryOut = new ByteArrayOutputStream();
        long entryBytes = 0L;
        int read;
        while ((read = zis.read(buffer)) != -1) {
          entryBytes += read;
          totalUncompressed += read;
          if (entryBytes > maxEntryBytes
              || totalUncompressed > transferProperties.getMaxTotalUncompressedBytes()) {
            throw new BadRequestException(
                ErrorCode.PIECE_IMPORT_SIZE_LIMIT_EXCEEDED,
                "Archive exceeds maximum allowed uncompressed size");
          }
          entryOut.write(buffer, 0, read);
        }

        entries.put(name, entryOut.toByteArray());
        zis.closeEntry();
      }
    } catch (BadRequestException e) {
      throw e;
    } catch (IOException e) {
      throw new BadRequestException(
          ErrorCode.PIECE_IMPORT_INVALID_ZIP, "Archive could not be read as a valid ZIP file");
    }

    return entries;
  }

  private void validateEntryPath(String name) {
    if (name == null
        || name.isBlank()
        || name.startsWith("/")
        || name.contains("\\")
        || name.contains("\0")
        || Arrays.asList(name.split("/")).contains("..")) {
      throw new BadRequestException(
          ErrorCode.PIECE_IMPORT_INVALID_ZIP, "Archive contains an unsafe entry path: " + name);
    }
  }

  private PieceExportManifest parseManifest(byte[] manifestBytes) {
    try {
      PieceExportManifest manifest =
          objectMapper.readValue(manifestBytes, PieceExportManifest.class);
      if (manifest == null) {
        throw new BadRequestException(
            ErrorCode.PIECE_IMPORT_INVALID_MANIFEST, "Manifest must not be empty");
      }
      return manifest;
    } catch (BadRequestException e) {
      throw e;
    } catch (JacksonException e) {
      throw new BadRequestException(
          ErrorCode.PIECE_IMPORT_INVALID_MANIFEST, "Manifest JSON is invalid: " + e.getMessage());
    }
  }

  private void validateManifest(PieceExportManifest manifest, Map<String, byte[]> entries) {
    if (manifest.getExportFormatVersion() != PieceExportManifest.CURRENT_EXPORT_FORMAT_VERSION) {
      throw new BadRequestException(
          ErrorCode.PIECE_IMPORT_UNSUPPORTED_VERSION,
          "Unsupported export format version: " + manifest.getExportFormatVersion(),
          Map.of("version", manifest.getExportFormatVersion()));
    }

    if (manifest.getPiece() == null
        || manifest.getPiece().getTitle() == null
        || manifest.getPiece().getTitle().isBlank()) {
      throw new BadRequestException(
          ErrorCode.PIECE_IMPORT_INVALID_MANIFEST, "Piece title must not be blank");
    }

    List<PieceExportManifest.ScoreSheetExport> sheets = manifest.getScoreSheets();
    if (sheets != null && !sheets.isEmpty()) {
      Set<Integer> seenPositions = new HashSet<>();
      for (PieceExportManifest.ScoreSheetExport sheet : sheets) {
        if (sheet == null || sheet.getPosition() == null || sheet.getPosition() < 0) {
          throw new BadRequestException(
              ErrorCode.PIECE_IMPORT_INVALID_MANIFEST, "Invalid score sheet position in manifest");
        }
        if (!seenPositions.add(sheet.getPosition())) {
          throw new BadRequestException(
              ErrorCode.PIECE_IMPORT_INVALID_MANIFEST,
              "Duplicate score sheet position in manifest: " + sheet.getPosition());
        }
        if (sheet.getTitle() == null || sheet.getTitle().isBlank()) {
          throw new BadRequestException(
              ErrorCode.SCORESHEET_TITLE_BLANK, "Score sheet title must not be blank");
        }
        if (sheet.getFile() == null || sheet.getFile().isBlank()) {
          throw new BadRequestException(
              ErrorCode.PIECE_IMPORT_MISSING_SCORESHEET,
              "Score sheet entry is missing file reference");
        }
        validateEntryPath(sheet.getFile());
        byte[] pngBytes = entries.get(sheet.getFile());
        if (pngBytes == null) {
          throw new BadRequestException(
              ErrorCode.PIECE_IMPORT_MISSING_SCORESHEET,
              "Referenced score sheet file not found in archive: " + sheet.getFile(),
              Map.of("filename", sheet.getFile()));
        }
        if (!hasPngSignature(pngBytes)) {
          throw new BadRequestException(
              ErrorCode.PIECE_IMPORT_INVALID_PNG,
              "Referenced score sheet file is not a valid PNG image: " + sheet.getFile(),
              Map.of("filename", sheet.getFile()));
        }
      }

      for (int i = 0; i < sheets.size(); i++) {
        if (!seenPositions.contains(i)) {
          throw new BadRequestException(
              ErrorCode.PIECE_IMPORT_INVALID_MANIFEST,
              "Score sheet positions must be contiguous starting at 0");
        }
      }
    }
  }

  private PreparedStructure prepareStructureWithNewIds(
      PieceStructureDocument rawStructure,
      List<PieceExportManifest.ScoreSheetExport> sortedSheets) {
    PieceStructureDocument doc =
        rawStructure != null ? rawStructure.copy() : PieceStructureDocument.empty();
    doc.setSchemaVersion(PieceStructureDocument.CURRENT_SCHEMA_VERSION);

    List<UUID> placeholderIds = new ArrayList<>(sortedSheets.size());
    Map<UUID, UUID> oldToPlaceholder = new HashMap<>();
    for (PieceExportManifest.ScoreSheetExport sheet : sortedSheets) {
      UUID placeholder = UUID.randomUUID();
      placeholderIds.add(placeholder);
      if (sheet.getId() != null) {
        oldToPlaceholder.put(sheet.getId(), placeholder);
      }
    }

    if (doc.getMeterChanges() != null) {
      for (MeterChange mc : doc.getMeterChanges()) {
        mc.setId(UUID.randomUUID());
      }
    }
    if (doc.getTempoEvents() != null) {
      for (TempoEvent te : doc.getTempoEvents()) {
        te.setId(UUID.randomUUID());
      }
    }
    if (doc.getRepeatRules() != null) {
      for (RepeatRule rr : doc.getRepeatRules()) {
        rr.setId(UUID.randomUUID());
        if (rr.getVoltas() != null) {
          for (Volta v : rr.getVoltas()) {
            v.setId(UUID.randomUUID());
          }
        }
      }
    }
    if (doc.getPauseRules() != null) {
      for (PauseRule pr : doc.getPauseRules()) {
        pr.setId(UUID.randomUUID());
      }
    }
    if (doc.getSections() != null) {
      for (VisualSection section : doc.getSections()) {
        section.setId(UUID.randomUUID());
      }
    }

    doc.remapScoreSheetIds(oldToPlaceholder);
    pieceStructureValidator.validate(doc, new HashSet<>(placeholderIds));
    return new PreparedStructure(doc, placeholderIds);
  }

  private void cleanupUploadedS3Keys(List<String> uploadedKeys) {
    for (String key : uploadedKeys) {
      try {
        s3Service.deleteFile(key);
      } catch (RuntimeException cleanupEx) {
        log.warn("Failed to clean up S3 object '{}' after import failure", key, cleanupEx);
      }
    }
  }

  private boolean hasZipSignature(byte[] bytes) {
    if (bytes == null || bytes.length < 4) {
      return false;
    }
    return bytes[0] == 0x50
        && bytes[1] == 0x4B
        && ((bytes[2] == 0x03 && bytes[3] == 0x04)
            || (bytes[2] == 0x05 && bytes[3] == 0x06)
            || (bytes[2] == 0x07 && bytes[3] == 0x08));
  }

  private boolean hasPngSignature(byte[] bytes) {
    if (bytes == null || bytes.length < PNG_SIGNATURE.length) {
      return false;
    }
    for (int i = 0; i < PNG_SIGNATURE.length; i++) {
      if (bytes[i] != PNG_SIGNATURE[i]) {
        return false;
      }
    }
    return true;
  }

  private String sanitizeFilename(String title) {
    if (title == null || title.isBlank()) {
      return "piece";
    }
    String normalized = Normalizer.normalize(title, Normalizer.Form.NFKD).replaceAll("\\p{M}+", "");
    String sanitized =
        normalized.replaceAll("[^a-zA-Z0-9._-]+", "-").replaceAll("^-+|-+$", "").toLowerCase();
    if (sanitized.isBlank()) {
      return "piece";
    }
    return sanitized.length() > 80 ? sanitized.substring(0, 80) : sanitized;
  }

  private String resolveInstanceHost() {
    if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
      HttpServletRequest request = attrs.getRequest();
      String forwardedHost = request.getHeader("X-Forwarded-Host");
      if (forwardedHost != null && !forwardedHost.isBlank()) {
        return forwardedHost.split(",")[0].trim();
      }
      String hostHeader = request.getHeader("Host");
      if (hostHeader != null && !hostHeader.isBlank()) {
        return hostHeader.trim();
      }
      String serverName = request.getServerName();
      if (serverName != null && !serverName.isBlank()) {
        int port = request.getServerPort();
        boolean isDefaultPort =
            ("http".equalsIgnoreCase(request.getScheme()) && port == 80)
                || ("https".equalsIgnoreCase(request.getScheme()) && port == 443)
                || port <= 0;
        return isDefaultPort ? serverName : serverName + ":" + port;
      }
    }
    return "unknown";
  }

  private String nullToEmpty(String value) {
    return value != null ? value : "";
  }
}
