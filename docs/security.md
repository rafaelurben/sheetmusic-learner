# security

## Authentication

The application uses OAuth2/OIDC for authentication. The authentication flow is handled entirely by the frontend using
the _react-oidc-context_ library (with `offline_access` enabled for refresh-token-based silent session renewal). The
frontend redirects the user to the external IdP for authentication and receives an ID token, access token, and refresh
token upon successful authentication.

The access token (JWT) is then included in the Authorization header of all REST API requests to the backend.
The JWT is also included in the initial STOMP CONNECT message to authenticate the WebSocket connection.
The backend validates the JWT for both REST API requests and WebSocket connections.

After signing in, the frontend calls `POST /api/v1/users/me/sync` before loading application data or opening the STOMP
connection. This endpoint is the only place that creates or updates the local `users` record from the JWT claims; all
other REST and STOMP endpoints perform a read-only user lookup and return `412 Precondition Failed` (or a STOMP error
event) if the user has not been initialized yet.

## Authorization

### Global Admin Role

The application supports an `ADMIN` role obtained exclusively from the OIDC `roles` claim (`"roles": ["ADMIN"]`,
requested via the `roles` scope). The admin role is **never persisted in the database**.

- **Backend**: `JwtUtils.createJwtAuthenticationConverter()` maps entries from the JWT `roles` claim to
  `ROLE_<role>` Spring Security authorities (e.g. `ROLE_ADMIN`). All `/api/v1/admin/**` endpoints require `ROLE_ADMIN`
  at both the HTTP security filter chain (`SecurityConfig`) and method level (`@PreAuthorize("hasRole('ADMIN')")`).
- **Scope**: Admin privileges are scoped strictly to `/api/v1/admin/**` (listing all users/pieces/rooms and listing or
  restoring deleted pieces/rooms). Regular piece and room endpoints continue to enforce per-resource ACLs.
- **Frontend**: Admin routes (`/admin/*`) are lazily loaded and guarded by the `ADMIN` claim; the Admin sidebar link
  is only shown when the current user holds the `ADMIN` role.

### Resource Permissions (ACL)

Every user can create pieces and rooms.
Both pieces and rooms share a generic ACL (access control list) backed by `Permission` (`TABLE_PER_CLASS`:
`piece_permissions` and `room_permissions`) defining which users have access and what role they hold (`OWNER`, `EDITOR`,
or `READER`).

Both pieces and rooms also have two visibility flags:

- `is_public`: allows direct-link access by UUID to any authenticated user without an explicit permission entry.
- `is_discoverable`: additionally displays the piece or room in public overview lists (`GET /api/v1/pieces`,
  `GET /api/v1/rooms`) and broadcasts list changes to `/topic/general`. Setting `is_discoverable = true` while
  `is_public = false` is rejected with `400 Bad Request`.

Defaults:

- Newly created pieces: `is_public = false`, `is_discoverable = false` (private).
- Newly created rooms: `is_public = true`, `is_discoverable = false` (accessible by direct link, not listed publicly).

Only users with read access to a piece can add it to a room, but once a piece is added to a room, all users present in
that room (`room_users`) can view it and practice with it, regardless of their direct permissions on the piece itself.
Subscribing to `/topic/room.{id}` checks room read access **before** creating a `RoomUser` row, preventing unauthorized
access to private rooms and preventing indirect access to private pieces shared in private rooms.

### Piece permission table

| Action                          | Owner | Editor | Reader [1] |
|---------------------------------|-------|--------|------------|
| Appear in public piece list [2] | ✅    | ✅     | ✅ [2]     |
| View metadata                   | ✅    | ✅     | ✅         |
| Edit metadata                   | ✅    | ✅     | ❌         |
| Switch public/discoverable      | ✅    | ❌     | ❌         |
| View permissions                | ✅    | ✅     | ✅         |
| Edit permissions                | ✅    | ❌     | ❌         |
| View scoresheets                | ✅    | ✅     | ✅         |
| Upload/update/delete scoresheet | ✅    | ✅     | ❌         |
| View sections                   | ✅    | ✅     | ✅         |
| Create/update/delete section    | ✅    | ✅     | ❌         |
| View & preview history          | ✅    | ✅     | ❌         |
| Restore from history            | ✅    | ❌     | ❌         |
| Add piece to a room             | ✅    | ✅     | ✅         |
| Delete piece                    | ✅    | ❌     | ❌         |

### Room permission table

| Action                                      | Owner | Editor | Reader [1] |
|---------------------------------------------|-------|--------|------------|
| Appear in public room list [2]              | ✅    | ✅     | ✅ [2]     |
| Access / join room by link & view metadata  | ✅    | ✅     | ✅         |
| View permissions                            | ✅    | ✅     | ✅         |
| View piece shared in room                   | ✅    | ✅     | ✅         |
| Send chat messages                          | ✅    | ✅     | ✅         |
| Edit room title                             | ✅    | ✅     | ❌         |
| Change selected piece                       | ✅    | ✅     | ❌         |
| Control playback (play/pause/pos/tempo/cnt) | ✅    | ✅     | ❌         |
| Switch public/discoverable                  | ✅    | ❌     | ❌         |
| Edit permissions                            | ✅    | ❌     | ❌         |
| Delete room                                 | ✅    | ❌     | ❌         |

[1]: Includes every authenticated user when `is_public` is `true` (direct link access).

[2]: For users without an explicit permission entry, the resource only appears in the list when both `is_public` and
`is_discoverable` are `true`.

### Decision: STOMP sessions

When a user opens a piece or joins a room, the frontend establishes a STOMP subscription to `/topic/piece.{id}` or
`/topic/room.{id}` to receive real-time updates (and, for rooms, creates a `RoomUser` presence entry). Authorization
for these subscriptions is checked on the initial STOMP `SUBSCRIBE` frame. That means that a user could potentially keep
the WebSocket connection alive and continue receiving updates (and keep their `RoomUser` row until unsubscribing) even
after their access has been revoked or the resource is switched to private. The STOMP specification does not provide a
way for the server to close a specific subscription or force the client to unsubscribe from a topic without closing the
entire WebSocket connection, which would disconnect the user from all rooms and real-time updates.

Decision: This is a low risk issue because readonly access to updates during an already-authorized session is not
security critical; once the user unsubscribes or disconnects, they cannot re-join or re-read the piece or room. I will
not implement any backend workaround for this issue.
