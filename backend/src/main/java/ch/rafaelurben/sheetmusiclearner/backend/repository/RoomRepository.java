/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.repository;

import ch.rafaelurben.sheetmusiclearner.backend.model.Room;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface RoomRepository extends JpaRepository<Room, UUID> {

  /**
   * Find all rooms listed for a user. This includes all public discoverable rooms and all rooms for
   * which the user has explicit permissions.
   */
  @Query(
      "SELECT r FROM Room r WHERE (r.isPublic = true AND r.isDiscoverable = true)"
          + " OR EXISTS (SELECT rp FROM RoomPermission rp"
          + " WHERE rp.room.id = r.id AND rp.user.id = :userId)")
  List<Room> findAccessibleByUserId(@Param("userId") UUID userId);
}
