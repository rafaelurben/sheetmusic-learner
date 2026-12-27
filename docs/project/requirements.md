# requirements

The following use-case diagram provides a general overview of the main features and interactions in the
sheetmusic-learner application:

```mermaid
flowchart LR
    AU(["Authenticated User"])
    PO(["Piece Owner"])
    PE(["Piece Editor"])
    RO(["Room Owner"])
    RV(["Room Visitor"])

    subgraph General
        UC_GetUser["Get user (REST)"]
    end

    subgraph Pieces
        UC_GetPieces["Get pieces (REST)"]
        UC_GetPiece["Get piece (REST)"]
        UC_CreatePiece["Create piece (REST)"]
        UC_TogglePublic["Toggle public status"]
        UC_AddUserPerm["Add user permission"]
        UC_RemoveUserPerm["Remove user permission"]
        UC_EditMetadata["Edit piece metadata"]
        UC_UploadScore["Upload score (REST)"]
        UC_EditStructure["Edit piece structure (sections, meter, tempo, repeats)"]
    end

    subgraph Rooms
        UC_GetRooms["Get rooms (REST)"]
        UC_GetRoom["Get room (REST)"]
        UC_CreateRoom["Create room (REST)"]
        UC_JoinRoom["Join room"]
        UC_UpdateRoomMeta["Update room metadata"]
        UC_ChangeSelected["Change selected piece"]
        UC_Play["Play"]
        UC_Pause["Pause"]
        UC_ChangeCurrentPosition["Select page"]
        UC_LeaveRoom["Leave room"]
        UC_SendChat["Send chat message"]
    end

    AU --- UC_GetUser
    AU --- UC_GetPieces
    AU --- UC_GetPiece
    AU --- UC_CreatePiece
    AU --- UC_GetRooms
    AU --- UC_GetRoom
    AU --- UC_CreateRoom
    AU --- UC_JoinRoom

    PO --- UC_TogglePublic
    PO --- UC_AddUserPerm
    PO --- UC_RemoveUserPerm

    PE --- UC_EditMetadata
    PE --- UC_UploadScore
    PE --- UC_EditStructure

    RO --- UC_UpdateRoomMeta
    RO --- UC_ChangeSelected
    RO --- UC_Play
    RO --- UC_Pause
    RO --- UC_ChangeCurrentPosition
    RO --- UC_LeaveRoom
    RO --- UC_SendChat

    RV --- UC_LeaveRoom
    RV --- UC_SendChat
```

This diagram only contains the required features. The features included in the use-cases are integrated in the following
requirements and are not listed separately to avoid redundancy.

## Requirements grouped by category

- Pieces
    - [FR-01 — Piece list and details](#fr-01--piece-list-and-details)
    - [FR-02 — Create piece](#fr-02--create-piece)
    - [FR-03 — Upload score](#fr-03--upload-score)
    - [FR-04 — Edit piece](#fr-04--edit-piece)
    - [FR-05 — Access control (ACL)](#fr-05--piece-access-control-acl)
    - [FR-06 — Manage sections](#fr-06--manage-sections)
    - [FR-07 — Time signature and tempo information](#fr-07--time-signature-and-tempo-information)
    - [FR-08 — Realtime collaborative editing](#fr-08--realtime-collaborative-editing)
    - [OFR-02 — Staff management](#ofr-02--staff-management)
    - [OFR-03 — Edit score](#ofr-03--edit-score)
    - [OFR-04 — Repeat sections](#ofr-04--repeat-sections)
- Player
    - [FR-09 — Page navigation](#fr-09--page-navigation)
    - [FR-10 — Playback with tempo multiplier](#fr-10--playback-with-tempo-multiplier)
    - [FR-11 — Visual cursor](#fr-11--visual-cursor)
    - [OFR-05 — Staff view](#ofr-05--staff-view)
    - [OFR-06 — Visual metronome](#ofr-06--visual-metronome)
    - [OFR-07 — Audio metronome](#ofr-07--audio-metronome)
    - [OFR-08 — Full-screen view](#ofr-08--full-screen-view)
- Rooms
    - [FR-12 — Create room](#fr-12--create-room)
    - [FR-13 — Share piece to room](#fr-13--share-piece-to-room)
    - [FR-14 — List, join and leave rooms](#fr-14--list-join-and-leave-rooms)
    - [FR-15 — Room chat](#fr-15--room-chat)
    - [FR-16 — Owner control & sync](#fr-16--owner-control--sync)
    - [OFR-01 — Change room visibility](#ofr-01--change-room-visibility)
- General/Other
    - [FR-17 — OAuth sign-in](#fr-17--oauth-sign-in)
    - [NFR-01 — File storage](#nfr-01--file-store)
    - [NFR-02 — Data storage](#nfr-02--data-store)
    - [NFR-03 — Realtime communication](#nfr-03--realtime-communication)
    - [NFR-04 — Responsive design](#nfr-04--responsive-design)
    - [NFR-05 — Audit-Logging](#nfr-05--audit-logging)
    - [ONFR-01 — User avatars via Gravatar](#onfr-01--user-avatars-via-gravatar)
- Qualitative requirements (QR)
    - [QR-01 — Maintainability: No redundancy](#qr-01--maintainability-no-redundancy)
    - [QR-02 — Maintainability: Project structure](#qr-02--maintainability-project-structure)
    - [QR-03 — Testability: Loose coupling](#qr-03--testability-loose-coupling)

## Mandatory Requirements

### Functional requirements (FR)

#### FR-01 — Piece list and details

Categories: Piece-management

A user can see a list of all pieces they have access to, with details such as title, composer and owner. A user can also
view the details of a specific piece, including its title, composer, owner and associated scores.

#### FR-02 — Create piece

Categories: Piece-management

A signed-in user can create a piece by providing a title and composer. The piece is stored on the server and can be
managed by the user. By default, the piece is private and only visible to the owner.

#### FR-03 — Upload score

Categories: Piece-management

A signed-in user can upload sheet music scores for a piece as a PDF. The score is uploaded to the server and stored for
later download. The score is associated with the piece and inherits its visibility and permissions.

#### FR-04 — Edit piece

Categories: Piece-management

The owner of a piece can edit the piece's metadata, including e.g. title and composer.

#### FR-05 — Piece access control (ACL)

Categories: Piece-management / Auth

The owner of a piece can define which users can view and edit the piece (Access Control List: `OWNER`, `EDITOR`,
`READER`). The owner can also make the piece public (direct-link access by any authenticated user) and optionally
discoverable (listed in the public piece overview; requires public).

#### FR-06 — Manage sections

Categories: Piece-management

An authorized user can define sections of a score, which are specific ranges of measures. Sections can be named (e.g.
"Chorus", "Verse", "Bridge"). Sections are associated with a specific score page and can be used for navigation and
playback. Sections can also be duplicated to quickly recreate repeated structures.

#### FR-07 — Time signature and tempo information

Categories: Piece-management

An authorized user can add time signature and tempo information to a score and sections.

#### FR-08 — Realtime collaborative editing

Categories: Piece-management

Changes made to a piece are immediately visible to other users viewing a piece.

#### FR-09 — Page navigation

Categories: Player

An authorized user can view scores page by page and navigate between pages.

#### FR-10 — Playback with tempo multiplier

Categories: Player

An authorized user can "play" a piece with a selected tempo multiplier, which starts displaying the current position in
the piece and automatically turns pages.

#### FR-11 — Visual cursor

Categories: Player

The player can enable a visual cursor that shows the current position in the score.

#### FR-12 — Create room

Categories: Rooms

A user can create rooms. By default, a newly created room is public (accessible by direct link) and not discoverable
(hidden from the public room list).

#### FR-13 — Share piece to room

Categories: Rooms

An owner or editor of a room can select a piece they have access to. The piece is shared with the room even if other
visitors wouldn't have direct access to the piece otherwise.

#### FR-14 — List, join and leave rooms

Categories: Rooms

Users can join and leave rooms they have access to. All discoverable rooms and rooms with explicit user permissions are
displayed in the room list and updated in real time when created, updated, or deleted.

#### FR-15 — Room chat

Categories: Rooms

Players in the same room can chat with each other.

#### FR-16 — Owner/editor control & sync

Categories: Rooms

Owners and editors of a room can navigate the selected score, edit the room title, change the piece, and start or pause
automatic playback. The current position in the score is synchronized for all users in the same room.

#### FR-17 — OAuth sign-in

Categories: Auth

A user can sign in using OAuth2/OIDC using a predefined external IdP.

### Non-functional requirements (NFR)

#### NFR-01 — File store

Categories: Data

Uploaded files are stored in an S3-compatible bucket.

#### NFR-02 — Data store

Categories: Data

Data about pieces, rooms and users is stored in a relational database (PostgreSQL).

#### NFR-03 — Realtime communication

Categories: Communication

The frontend and backend communicate in real-time using STOMP over WebSockets.

#### NFR-04 — Responsive design

Categories: UI

The frontend should be responsive and work well on different screen sizes, including mobile devices.

#### NFR-05 — Audit-Logging

Categories: Other

All user actions are logged on the server.

## Optional requirements

### Optional functional requirements (OFR)

#### OFR-01 — Change room visibility

Categories: Rooms

A room owner can select and change the visibility (`is_public` for direct-link access, `is_discoverable` for public list
visibility) and access restriction (generic `OWNER` / `EDITOR` / `READER` ACL) of a room.

#### OFR-02 — Staff management

Categories: Piece-management

Separate staffs of a score (on the same sheet) can be separately managed. For example, a score with a voice and a piano
staff can be displayed with only the voice staff, only the piano staff or both staffs. All section should contain a
subset of staffs.

#### OFR-03 — Edit score

Categories: Piece-management

The owner of a score can replace the uploaded PDF with a new version.

#### OFR-04 — Repeat sections

Categories: Piece-management

An authorized user can mark sections of a score as repeat sections, which are repeated a specified number of times
during playback.

#### OFR-05 — Staff view

Categories: Player

Every user can select the staff(s) they want to see for a specific piece. The selected staffs are stored in the user's
preferences and applied whenever the user views that piece.

#### OFR-06 — Visual metronome

Categories: Player

The user can enable a visual metronome that shows the current beat and tempo.

#### OFR-07 — Audio metronome

Categories: Player

The user can enable an audio metronome that plays a click sound on the current beat.

#### OFR-08 — Full-screen view

Categories: Player

The user can optionally display the player in full-screen mode.

### Optional non-functional requirements (ONFR)

#### ONFR-01 — User avatars via Gravatar

Categories: UI

Users see avatars of other users in the same room. The avatars are provided by Gravatar based on the users' email
addresses.

## Qualitative requirements (QR)

#### QR-01 — Maintainability: No redundancy

Categories: Maintainability

Code, especially models used in communication, should be duplicated as little as possible. To help with this, tools like
OpenAPI generator shall be used, so models can be reused for frontend and backend without defining them twice.

#### QR-02 — Maintainability: Project structure

Categories: Maintainability

The project should be organized in a way that matches the typical and/or recommended structure for the used tools.

#### QR-03 — Testability: Loose coupling

Categories: Testability

Code should be written with testability in mind, reducing coupling as much as possible.

## Dictionary

| DE       | EN          | Description                                               |
|----------|-------------|-----------------------------------------------------------|
| Stück    | Piece       | A piece of musical work.                                  |
| Partitur | Score       | The sheet music of a piece.                               |
| Zeile    | Staff/Stave | A single instrument's part in a score (en: [1] / de: [2]) |
| Raum     | Room        | A virtual place where collaborative learning happens.     |

[1]: https://en.wikipedia.org/wiki/Staff_(music)#Ensemble_staves

[2]: https://de.wikipedia.org/wiki/Notensystem_(Musik)

## Completion status

| ID      | Status | Description                                                                                           |
|---------|--------|-------------------------------------------------------------------------------------------------------|
| FR-01   | ✅     | Piece list and details - fully implemented with piece metadata display                                |
| FR-02   | ✅     | Create piece - users can create pieces with title and composer                                        |
| FR-03   | ✅     | Upload score - PDF upload converted to PNG sheets and stored in S3                                    |
| FR-04   | ✅     | Edit piece - metadata editing with STOMP real-time sync                                               |
| FR-05   | ✅     | Piece ACL - access control with OWNER/EDITOR/READER permissions                                       |
| FR-06   | ✅     | Manage sections - create/edit/delete sections with metadata                                           |
| FR-07   | ✅     | Time signature & tempo - sections have time signature and BPM fields                                  |
| FR-08   | ✅     | Realtime collaborative editing - all changes synced via STOMP/WebSocket                               |
| FR-09   | ✅     | Page navigation - navigate pages via sections as player controls                                      |
| FR-10   | ✅     | Playback with tempo multiplier - player with adjustable tempo                                         |
| FR-11   | ✅     | Visual cursor - current section position and progress displayed                                       |
| FR-12   | ✅     | Create room - users can create rooms from home page                                                   |
| FR-13   | ✅     | Share piece to room - room owner can select piece to share                                            |
| FR-14   | ✅     | List/join/leave rooms - room discovery and implicit join/leave                                        |
| FR-15   | ✅     | Room chat - real-time messaging via STOMP; not persisted                                              |
| FR-16   | ✅     | Owner control & sync - owner can control playback, synced to all users                                |
| FR-17   | ✅     | OAuth sign-in - OIDC authentication with external provider                                            |
| NFR-01  | ✅     | File storage - S3-compatible bucket with AWS SDK implementation                                       |
| NFR-02  | ✅     | Data storage - PostgreSQL with Spring Data JPA and Liquibase migrations                               |
| NFR-03  | ✅     | Realtime communication - STOMP over WebSocket protocol                                                |
| NFR-04  | ✅     | Responsive design - Tailwind CSS for mobile/tablet/desktop                                            |
| NFR-05  | ✅     | Audit logging - Hibernate Envers tracks all entity changes                                            |
| OFR-01  | ✅     | Change room visibility - generic ACLs (`OWNER`/`EDITOR`/`READER`), `is_public`, and `is_discoverable` |
| OFR-02  | ❌     | Staff management - not implemented, no staff/instrument separation model                              |
| OFR-03  | ◐      | Edit score - upload of new scoresheets, deletion of existing; no direct replacement                   |
| OFR-04  | ✅     | Repeat sections - repeat count field in sections                                                      |
| OFR-05  | ❌     | Staff view - not implemented as OFR-02 is missing                                                     |
| OFR-06  | ✅     | Visual metronome - animated beat indicator during playback                                            |
| OFR-07  | ✅     | Audio metronome - Web Audio API with click sounds                                                     |
| OFR-08  | ✅     | Full-screen view - available in room viewer                                                           |
| ONFR-01 | ✅     | User avatars - implemented via OIDC picture property                                                  |
| QR-01   | ✅     | No redundancy - OpenAPI specification ensures single source of truth                                  |
| QR-02   | ✅     | Project structure - standard Spring Boot + React/Vite + TypeScript layout                             |
| QR-03   | ✅     | Loose coupling - service layer abstraction, STOMP for async, dependency injection                     |
