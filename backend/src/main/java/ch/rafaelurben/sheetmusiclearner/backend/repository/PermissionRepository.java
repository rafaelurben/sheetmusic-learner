/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.repository;

import ch.rafaelurben.sheetmusiclearner.backend.api.dto.PermissionType;
import ch.rafaelurben.sheetmusiclearner.backend.model.Permission;
import ch.rafaelurben.sheetmusiclearner.backend.model.PiecePermission;
import ch.rafaelurben.sheetmusiclearner.backend.model.RoomPermission;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface PermissionRepository extends JpaRepository<Permission, UUID> {

  interface TargetPermissionProjection {
    UUID getTargetId();

    PermissionType getPermissionType();
  }

  @Query(
      "SELECT pp.piece.id AS targetId, pp.permissionType AS permissionType"
          + " FROM PiecePermission pp WHERE pp.user.id = :userId")
  List<TargetPermissionProjection> findPiecePermissionsByUserId(@Param("userId") UUID userId);

  @Query(
      "SELECT rp.room.id AS targetId, rp.permissionType AS permissionType"
          + " FROM RoomPermission rp WHERE rp.user.id = :userId")
  List<TargetPermissionProjection> findRoomPermissionsByUserId(@Param("userId") UUID userId);

  @Query(
      "SELECT CASE WHEN COUNT(pp) > 0 THEN true ELSE false END FROM PiecePermission pp"
          + " WHERE pp.piece.id = :pieceId AND pp.user.id = :userId")
  boolean existsByPieceIdAndUserId(@Param("pieceId") UUID pieceId, @Param("userId") UUID userId);

  @Query(
      "SELECT CASE WHEN COUNT(rp) > 0 THEN true ELSE false END FROM RoomPermission rp"
          + " WHERE rp.room.id = :roomId AND rp.user.id = :userId")
  boolean existsByRoomIdAndUserId(@Param("roomId") UUID roomId, @Param("userId") UUID userId);

  @Query(
      "SELECT CASE WHEN COUNT(pp) > 0 THEN true ELSE false END FROM PiecePermission pp"
          + " WHERE pp.piece.id = :pieceId AND pp.user.id = :userId"
          + " AND pp.permissionType IN :permissionTypes")
  boolean existsByPieceIdAndUserIdAndPermissionTypeIn(
      @Param("pieceId") UUID pieceId,
      @Param("userId") UUID userId,
      @Param("permissionTypes") Set<PermissionType> permissionTypes);

  @Query(
      "SELECT CASE WHEN COUNT(rp) > 0 THEN true ELSE false END FROM RoomPermission rp"
          + " WHERE rp.room.id = :roomId AND rp.user.id = :userId"
          + " AND rp.permissionType IN :permissionTypes")
  boolean existsByRoomIdAndUserIdAndPermissionTypeIn(
      @Param("roomId") UUID roomId,
      @Param("userId") UUID userId,
      @Param("permissionTypes") Set<PermissionType> permissionTypes);

  @Query("SELECT pp FROM PiecePermission pp WHERE pp.piece.id = :pieceId AND pp.user.id = :userId")
  Optional<PiecePermission> findByPieceIdAndUserId(
      @Param("pieceId") UUID pieceId, @Param("userId") UUID userId);

  @Query("SELECT rp FROM RoomPermission rp WHERE rp.room.id = :roomId AND rp.user.id = :userId")
  Optional<RoomPermission> findByRoomIdAndUserId(
      @Param("roomId") UUID roomId, @Param("userId") UUID userId);

  @Query(
      "SELECT COUNT(pp) FROM PiecePermission pp"
          + " WHERE pp.piece.id = :pieceId AND pp.permissionType = :permissionType")
  long countByPieceIdAndPermissionType(
      @Param("pieceId") UUID pieceId, @Param("permissionType") PermissionType permissionType);

  @Query(
      "SELECT COUNT(rp) FROM RoomPermission rp"
          + " WHERE rp.room.id = :roomId AND rp.permissionType = :permissionType")
  long countByRoomIdAndPermissionType(
      @Param("roomId") UUID roomId, @Param("permissionType") PermissionType permissionType);
}
