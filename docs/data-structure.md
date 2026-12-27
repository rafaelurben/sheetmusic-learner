# data structure

Structured data is stored in a PostgreSQL database. The general structure is included in the following diagram.

```mermaid
erDiagram
    USER {
        uuid id PK
        varchar first_name
        varchar last_name
        varchar email
        varchar avatar_url
        datetime timestamp_created
        datetime timestamp_updated
    }

    PIECE {
        uuid id PK
        varchar title
        varchar composer
        varchar year
        varchar description
        varchar difficulty
        varchar bpm_range
        boolean is_public
        boolean is_discoverable
        datetime timestamp_created
        datetime timestamp_updated
    }

    PIECE_STRUCTURE {
        uuid piece_id PK, FK
        int version
        jsonb structure "meterChanges, tempoEvents, repeatRules, pauseRules, sections"
        datetime timestamp_created
        datetime timestamp_updated
    }

    SCORE_SHEET {
        uuid id PK
        uuid piece_id FK
        int position
        varchar title
        varchar s3_key
        varchar image_url
        datetime timestamp_created
        datetime timestamp_updated
    }

    PIECE_PERMISSION {
        uuid id PK
        uuid piece_id FK "UK(piece_id, user_id)"
        uuid user_id FK "UK(piece_id, user_id)"
        varchar permission_type "OWNER | EDITOR | READER"
        datetime timestamp_created
        datetime timestamp_updated
    }

    ROOM {
        uuid id PK
        uuid piece_id FK
        varchar title
        boolean is_public
        boolean is_discoverable
        boolean playing
        int last_play_section_position
        datetime last_play_timestamp
        float tempo_multiplier
        boolean count_in
        datetime timestamp_created
        datetime timestamp_updated
    }

    ROOM_PERMISSION {
        uuid id PK
        uuid room_id FK "UK(room_id, user_id)"
        uuid user_id FK "UK(room_id, user_id)"
        varchar permission_type "OWNER | EDITOR | READER"
        datetime timestamp_created
        datetime timestamp_updated
    }

    ROOM_USER {
        uuid room_id PK, FK
        uuid user_id PK, FK
        datetime timestamp_created
        datetime timestamp_updated
    }

    PIECE ||--|| PIECE_STRUCTURE : "has timeline"
    PIECE ||--o{ SCORE_SHEET : "has pages"
    USER ||--o{ PIECE_PERMISSION : "has"
    PIECE ||--|{ PIECE_PERMISSION : "grants"
    PIECE ||--o{ ROOM : "practiced in"
    USER ||--o{ ROOM_PERMISSION : "has"
    ROOM ||--|{ ROOM_PERMISSION : "grants"
    ROOM ||--o{ ROOM_USER : "online"
    USER ||--o{ ROOM_USER : "present in"
```

A `piece` (Stück) is the main entity, representing a piece of music. It contains multiple `scoresheet` entries, each of
which represents a single page of the piece (ordered by `position`), and a 1-to-1 `piece_structure` row storing the
piece's musical timeline and visual section layout as a versioned JSONB document.

### Musical Timeline & `piece_structures` (JSONB)

Rather than storing meter, tempo, repeats, pauses, and visual highlight regions on a single `sections` table, a piece's
musical structure is decoupled into independent tracks anchored to a 1-indexed `(bar, beat)` coordinate system and
persisted in a dedicated 1-to-1 table **`piece_structures`** (`piece_id` PK/FK -> `pieces.id`, `version` integer for
optimistic locking, `structure` `JSONB`):

- **`meterChanges`**: time signature definitions (`startBar`, `numerator`, `denominator`), sorted by `startBar`. Each
  entry remains active until the next `startBar` (or `totalBars`).
- **`tempoEvents`**: step tempo changes (`type = SET` at `(startBar, startBeat)`) and gradual ramps (`type = RAMP` from
  `(startBar, startBeat)` to `(endBar, endBeat)`) supporting fixed curve templates (`LINEAR`, `EASE_IN`, `EASE_OUT`,
  `EASE_IN_OUT`, `EXPONENTIAL`) for *accelerandi* and *ritardandi*, including mid-bar start/end positions.
- **`repeatRules`**: repeat spans `[startBar, endBar]` with `repeatCount >= 2` (disjoint or strictly nested), independent
  of visual section boundaries. Each repeat rule also includes a `voltas` list (`passes`, `startBar`, `endBar`) for
  1st/2nd/nth endings (planned in the schema; currently `NOT_IMPLEMENTED` when non-empty).
- **`pauseRules`**: playback pause points placed after a given bar (`afterBar`, optional `onPass`).
- **`sections`**: visual score-sheet highlight regions and navigation markers (`position`, `name`, `startBar`, `endBar`,
  `scoreSheetId`, `posX1..posY2`).

Keeping `piece_structures` in a separate 1-to-1 table (instead of a column on `pieces`) ensures overview list queries
(`GET /api/v1/pieces`) never read or deserialize the JSONB document, and metadata-only edits on `pieces` do not duplicate
the JSONB payload in `piece_structures_aud`. `PieceStructure` is `@Audited` via Hibernate Envers so every structural
revision is captured atomically and can be previewed or reverted as a single snapshot.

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
