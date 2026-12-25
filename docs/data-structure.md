# data structure

Structured data is stored in a PostgreSQL database. The general structure is included in the following diagram.

![Data structure diagram](./assets/diagrams/database-diagram.svg)

A `piece` (Stück) is the main entity, representing a piece of music. It consists of multiple `sections` (Abschnitte),
which are ordered by their `position`. It also contains multiple `scoresheet` entries, each of which represents a
single page of the piece. Each `scoresheet` has a `position` to determine its order within the piece.

`room` is the second major entity, representing a practice room where users can join and practice together. Each
`room` may be associated with a single `piece`, which is the piece being practiced in that room. Currently joined
(online) users in a room's WebSocket session are tracked separately as ephemeral presence in the `room_users` table.

### Generic permissions (`TABLE_PER_CLASS`)

Both pieces and rooms share the same ACL model through the abstract `@Audited` JPA root entity `Permission` using
`@Inheritance(strategy = InheritanceType.TABLE_PER_CLASS)` (with a surrogate UUID primary key `id`, `user_id`, and
`permission_type`: `OWNER`, `EDITOR`, or `READER`):

- **`piece_permissions`** (`PiecePermission`): links users to pieces with a `NOT NULL` FK to `pieces.id` and `users.id`
  and a unique constraint on `(piece_id, user_id)`.
- **`room_permissions`** (`RoomPermission`): links users to rooms with a `NOT NULL` FK to `rooms.id` and `users.id` and
  a unique constraint on `(room_id, user_id)`.

`Piece` and `Room` both implement the sealed `Permissible` interface and expose two visibility flags:

- `is_public`: allows direct-link access by UUID for any authenticated user without an explicit permission entry.
- `is_discoverable`: additionally lists the piece or room in public overview lists and broadcasts list updates on
  `/topic/general`. Requires `is_public = true`.

Default visibility for newly created pieces is private (`is_public = false, is_discoverable = false`). Default
visibility for newly created rooms is public but unlisted (`is_public = true, is_discoverable = false`).

`Piece.permissions` and `Room.permissions` are marked `@NotAudited` on the collection side so permission edits do not
emit noisy revisions on `pieces_aud` / `rooms_aud`; the permission rows themselves are still audited in
`piece_permissions_aud` and `room_permissions_aud`.

## Audit via Hibernate Envers

Note: Audit tables and the `revinfo` table are not included in the diagram above for simplicity.

The `revinfo` table is used by the Hibernate Envers library to track entity revisions. It contains metadata about each
revision, such as the revision number, timestamp, and the user who made the change. Each entity marked with `@Audited`
will have its changes tracked in a corresponding audit table (`<table>_AUD`).

The `revinfo` entity is implemented by the `AuditRevisionEntry` class, which is annotated with `@RevisionEntity`.

The `AuditRevisionListener` class implements the `RevisionListener` interface and is responsible for populating the
`revinfo` table with relevant information during each revision.

The audit data is currently only used for restoring previous versions of pieces in `PieceHistoryService`.

Docs: https://docs.hibernate.org/orm/current/userguide/html_single/#envers-basics
