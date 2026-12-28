# communication

This document contains a general overview of the communication protocols and endpoints used.

## Synchronous communication

Available as REST endpoints.

Endpoint base: `/api/v1/`

| Method | Endpoint                                   | Description                   |
|--------|--------------------------------------------|-------------------------------|
| GET    | `users/me`                                 | Get the current user.         |
| GET    | `users/by-email?email=...`                 | Get a user by email.          |
| GET    | `pieces`                                   | Get all accessible pieces.    |
| POST   | `pieces`                                   | Create a new piece.           |
| GET    | `pieces/{id}`                              | Get a specific piece.         |
| DELETE | `pieces/{id}`                              | Delete a specific piece.      |
| POST   | `pieces/{id}/score/upload`                 | Upload new score sheets.      |
| GET    | `pieces/{id}/history`                      | Get all revisions of a piece  |
| POST   | `pieces/{id}/history/{revisionId}/revert`  | Revert a piece to a revision  |
| GET    | `pieces/{id}/history/{revisionId}/preview` | Preview a piece at a revision |
| GET    | `rooms`                                    | Get all accessible rooms      |
| POST   | `rooms`                                    | Create a new room.            |
| GET    | `rooms/{id}`                               | Get a specific room.          |
| DELETE | `rooms/{id}`                               | Delete a specific room.       |

A detailed description of the REST API endpoints can be found in the [OpenAPI document](../openapi.yml).

## Asynchronous communication

Protocol: STOMP over WebSockets.

WebSocket-Endpoint: `/ws`

### Topics

Topics are used for broadcasting messages from the server to clients.

| Name                      | Destination                 | Description                                                       |
|---------------------------|-----------------------------|-------------------------------------------------------------------|
| [General](#topic-general) | `/topic/general`            | General messages (e.g. room created, public piece deleted)        |
| [Piece](#topic-piece)     | `/topic/piece.{id}`         | Changes made to a piece                                           | 
| [Room](#topic-room)       | `/topic/room.{id}`          | Messages for people in a room: state changes, chat messages, etc. |
| [User](#topic-user)       | `/user/queue/notifications` | Per-user queue for messages only for specific users [1]           |

Messages sent to topics are sent in JSON and have the following format:

```json5
{
  "type": "string",
  "payload": {
    /* message specific content */
  }
}
```

#### Topic: General

List-availability events on `/topic/general` are only broadcast for **discoverable** resources
(`isPublic = true && isDiscoverable = true`) and remain strictly user-agnostic (`userPermissionType` is omitted/`null`).
For non-discoverable resources (private or public-unlisted), list events are sent only to explicitly permitted users via
`/user/queue/notifications`. Per-user `piece-now-available` and `room-now-available` events sent via
`/user/queue/notifications` populate `userPermissionType` for that recipient.

- `type`: `piece-now-available`
    - Description: A piece became discoverable. Clients should add it to their lists.
    - Payload:
      ```json5
      {
        "piece": {/* PieceMetadata */}
      }
      ```
- `type`: `piece-metadata-updated`
    - Description: A piece's metadata (title, composer, visibility) was updated. Clients should update the piece in
      their lists.
    - Payload:
      ```json5
      {
        "piece": {/* PieceMetadata */}
      }
      ```
- `type`: `piece-now-unavailable`
    - Description: A piece was deleted or became non-discoverable. Clients should remove it from their lists.
    - Payload:
      ```json5
      {
        "pieceId": "string"
      }
      ```
- `type`: `room-now-available`
    - Description: A room became discoverable. Clients should add it to their lists.
    - Payload:
      ```json5
      {
        "room": {/* RoomMetadataDto */}
      }
      ```
- `type`: `room-metadata-updated`
    - Description: A room's metadata (title, pieceId, visibility) was updated. Sent to `/topic/general` only when
      discoverable, otherwise only to explicitly permitted users. Clients should update the room in their lists.
    - Payload:
      ```json5
      {
        "room": {/* RoomMetadataDto */}
      }
      ```
- `type`: `room-now-unavailable`
    - Description: A room was deleted or became non-discoverable. Clients should remove it from their lists.
    - Payload:
      ```json5
      {
        "roomId": "string"
      }
      ```

#### Topic: Piece

Only users that are currently viewing this piece (e.g. in a piece editor) will subscribe to this topic, so messages here
are relevant only for those users.

- `type`: `metadata-updated`: see `piece-metadata-updated` in the general topic.
- `type`: `structure-updated`
    - Description: The piece's musical structure (sections, meter changes, tempo events, repeat rules, pause rules, or
      bar count) was updated. Sent after any validated structure command or when a deleted score sheet clears section
      references.
    - Payload:
      ```json5
      {
        "structure": {/* PieceStructureDto */}
      }
      ```
- `type`: `score-sheet-added`
    - Description: A new score sheet was added to the piece.
    - Payload:
      ```json5
      {
        "scoreSheet": {/* ScoreSheetDto */}
      }
      ```
- `type`: `score-sheet-updated`
    - Description: A score sheet title or position was updated.
    - Payload:
      ```json5
      {
        "scoreSheet": {/* ScoreSheetDto */}
      }
      ```
- `type`: `score-sheet-removed`
    - Description: A score sheet was deleted from the piece.
    - Payload:
      ```json5
      {
        "scoreSheetId": "uuid"
      }
      ```
- `type`: `permission-added`
    - Description: A user permission was added to the piece.
    - Payload:
      ```json5
      {
        "user": {/* UserDto */},
        "permissionType": "<PermissionType>"
      }
      ```
- `type`: `permission-updated`
    - Description: A user permission was updated.
    - Payload:
      ```json5
      {
        "userId": "uuid",
        "permissionType": "<PermissionType>"
      }
      ```
- `type`: `permission-removed`
    - Description: A user permission was removed from the piece.
    - Payload:
      ```json5
      {
        "userId": "uuid"
      }
      ```
- `type`: `piece-history-reverted`
    - Description: The piece was reverted to a previous revision.
    - Payload:
      ```json5
      {
        "piece": {/* PieceDto */}
      }
      ```
  - History entries returned by the REST API include `revisionKind` (`DEFAULT` for regular revisions and `REVERT`
    for revisions created by a revert action).
- `type`: `piece-deleted`
    - Description: The piece was deleted.
    - Payload: *none*

#### Topic: Room

Only users that are currently in this room are subscribed to this topic, so messages here are relevant only for those
users.

- `type`: `metadata-updated`
    - Description: A room's metadata (title, visibility) was updated.
    - Payload:
      ```json5
      {
        "room": {/* RoomMetadataDto */}
      }
      ```
- `type`: `piece-changed`
    - Description: The selected piece for the room was changed.
    - Payload:
      ```json5
      {
        "pieceId": "uuid"
      }
      ```
- `type`: `user-joined`
    - Description: A user joined the room topic/session.
    - Payload:
      ```json5
      {
        "user": {/* UserDto */}
      }
      ```
- `type`: `user-left`
    - Description: A user left the room topic/session.
    - Payload:
      ```json5
      {
        "userId": "uuid"
      }
      ```
- `type`: `playback-state-changed`
    - Description: The playback state in the room was changed (started, paused, or position changed).
    - Payload:
      ```json5
      {
        "playing": true,
        "lastPlayBar": 5,
        "lastPlayTimestamp": "2026-06-20T12:45:00Z",
        "tempoMultiplier": 1.0,
        "countIn": true
      }
      ```
- `type`: `chat-message`
    - Description: A new chat message was sent in the room.
    - Payload:
      ```json5
      {
        "messageId": "uuid",
        "sender": {/* UserDto */},
        "content": "string",
        "timestamp": "2024-01-01T12:00:00Z"
      }
      ```
- `type`: `permission-added`
    - Description: A user permission was added to the room.
    - Payload:
      ```json5
      {
        "user": {/* UserDto */},
        "permissionType": "<PermissionType>"
      }
      ```
- `type`: `permission-updated`
    - Description: A user permission was updated on the room.
    - Payload:
      ```json5
      {
        "userId": "uuid",
        "permissionType": "<PermissionType>"
      }
      ```
- `type`: `permission-removed`
    - Description: A user permission was removed from the room.
    - Payload:
      ```json5
      {
        "userId": "uuid"
      }
      ```
- `type`: `room-deleted`
    - Description: The room was deleted.
    - Payload: *none*

#### Topic: User

This is a special topic that is only subscribed to by a single user. It is used for sending messages that are only
relevant for a specific user, such as error messages or notifications about actions that the user performed. [1]

- `type`: `error`
    - Description: An error occurred while processing a message sent by the user. The payload contains a machine-readable
      `code` (plus optional `params`) for frontend i18n lookup, along with `error` and `message` as human-readable
      fallbacks.
    - Payload:
      ```json5
      {
        "error": "Human-readable error title (fallback)",
        "code": "MACHINE_READABLE_ERROR_CODE",
        "message": "Human-readable error message (fallback)",
        "params": {},
      }
      ```
- `type`: `piece-user-permission-updated`
    - Description: The current user's direct permission for a piece was updated, or removed on a discoverable piece
      (`userPermissionType: null`).
    - Payload:
      ```json5
      {
        "pieceId": "uuid",
        "userPermissionType": "<PermissionType> | null"
      }
      ```
- `type`: `room-user-permission-updated`
    - Description: The current user's direct permission for a room was updated, or removed on a discoverable room
      (`userPermissionType: null`).
    - Payload:
      ```json5
      {
        "roomId": "uuid",
        "userPermissionType": "<PermissionType> | null"
      }
      ```
- Plus all message types from the general topic (with `userPermissionType` populated on `piece-now-available` and
  `room-now-available`).

### Application destinations

Application destinations are used for sending messages from clients to the server.

| Destination                          | Description                                                 | Payload                              |
|--------------------------------------|-------------------------------------------------------------|--------------------------------------|
| `/app/piece.{id}/update`             | Edit piece metadata                                         | Piece metadata                       |
| `/app/piece.{id}/score-sheet/update` | Edit score sheet title and/or position                      | Score sheet id, updates              |
| `/app/piece.{id}/score-sheet/delete` | Delete a score sheet                                        | Score sheet id                       |
| `/app/piece.{id}/structure/command`  | Apply a validated mutation to the piece's musical structure | `expectedVersion`, command `type` & payload |
| `/app/piece.{id}/permission/add`     | Add a user permission                                       | User id, permission type             |
| `/app/piece.{id}/permission/update`  | Update a user permissions                                   | User id, permission type             |
| `/app/piece.{id}/permission/remove`  | Remove a user permissions                                   | User id                              |
| `/app/room.{id}/update`              | Update room metadata (editor/owner; visibility owner only)  | Room title, isPublic, isDiscoverable |
| `/app/room.{id}/change-piece`        | Change selected piece for the room (editor/owner action)    | Piece id                             |
| `/app/room.{id}/permission/add`      | Add a user permission to the room (owner action)            | User id, permission type             |
| `/app/room.{id}/permission/update`   | Update a user permission on the room (owner action)         | User id, permission type             |
| `/app/room.{id}/permission/remove`   | Remove a user permission from the room (owner action)       | User id                              |
| `/app/room.{id}/control/play`        | Start playback in the room (editor/owner action)            |                                      |
| `/app/room.{id}/control/pause`       | Pause playback in the room (editor/owner action)            | Optional bar number                  |
| `/app/room.{id}/control/position`    | Change current bar position (editor/owner action)           | Bar number                           |
| `/app/room.{id}/control/config`      | Update playback configuration while paused (editor/owner)   | Tempo multiplier, count in           |
| `/app/room.{id}/chat`                | Send a chat message to a room (any user with read access)   | Message                              |

**Structure commands** (`/app/piece.{id}/structure/command`) use a discriminated JSON union (keyed by `commandType`)
with a command-in, snapshot-out pattern to keep concurrent edits safe and atomic. Every command carries an
optimistic-locking `expectedVersion` (matching `PieceStructureDto.version`), `commandType`, and the command-specific
fields at the top level:

```json5
{
  "commandType": "UPSERT_TEMPO_EVENT",
  "expectedVersion": 4,
  "type": "RAMP",
  "startBar": 12,
  "startBeat": 3.0,
  "endBar": 14,
  "endBeat": 1.0,
  "targetBpm": 140,
  "curve": "EASE_IN",
  "label": "accel."
}
```

Supported `commandType` values:
- `SET_TOTAL_BARS`: `{ totalBars }`
- `INSERT_BARS` / `DELETE_BARS`: `{ atBar, count }` (atomically shifts downstream bar numbers across all tracks)
- `UPSERT_SECTION` / `REMOVE_SECTION` / `REORDER_SECTIONS`
- `UPSERT_METER_CHANGE` / `REMOVE_METER_CHANGE`
- `UPSERT_TEMPO_EVENT` / `REMOVE_TEMPO_EVENT`
- `UPSERT_REPEAT_RULE` / `REMOVE_REPEAT_RULE` (including optional `voltas` endings)
- `UPSERT_PAUSE_RULE` / `REMOVE_PAUSE_RULE`

If `expectedVersion` does not match the current persisted version, the server rejects the command with a conflict error
on `/user/queue/notifications` so the client can resync. On success, the server increments `version` and broadcasts the
updated `PieceStructureDto` via `structure-updated` on `/topic/piece.{id}`.

**Room join** and **leave** actions are handled by subscribing and unsubscribing to the room topic, so there are no
specific application destinations for that. A session disconnect event is also considered a leave action and handled
accordingly.

Every message sent to an application destination is validated on the server. If the message is...

- ... well-formed and the user has permission to perform the action, the message is processed and an appropriate
  response is sent to all affected clients (e.g. all clients in a room if a piece is changed).
- ... well-formed but the user doesn't have permission to perform the action, an error message is sent to the user via
  the special user queue ([1]).
- ... not well-formed, an error message is sent to the user via the special user queue ([1]) and the message is
  discarded without any further processing.

[1]: https://docs.spring.io/spring-framework/reference/web/websocket/stomp/user-destination.html
