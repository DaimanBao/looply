# BACKEND STRUCTURE — Looply (Academic Phase 1)

## Goal
Organize Express.js + TypeScript as **Modular Monolith**, separating responsibilities for extension, testing, maintenance. Directional structure; create files only when functionality truly needs them.

```text
backend/
├── prisma/
│   ├── schema.prisma             # Prisma data model
│   ├── migrations/               # Controlled migrations
│   └── seed.ts                   # Sample data when needed
├── src/
│   ├── app.ts                    # Initialize Express, middleware, mount routes
│   ├── server.ts                 # Start HTTP + realtime, shutdown
│   ├── bootstrap.ts              # Compose app, logger, Prisma, HTTP server
│   ├── features.ts               # Composition root for public services, providers, routers, cleanup
│   ├── runtime/                  # Startup/shutdown lifecycle, never reads env
│   ├── config/                   # Read + validate environment config
│   ├── development/              # Opt-in fake OTP inspector: config, read-only reader, separate listener
│   ├── shared/
│   │   ├── database/             # Prisma client/adapter, connection management
│   │   ├── errors/               # App errors and shared error handling
│   │   ├── http/                 # Decimal serialization and shared cursor contract
│   │   ├── middleware/           # Auth request, validation, error handling
│   │   ├── logger/               # Logging with sensitive-data control
│   │   ├── utils/                # Truly shared utilities
│   │   └── types/                # Shared types
│   ├── modules/
│   │   ├── auth/
│   │   ├── user/
│   │   ├── listing/
│   │   ├── media/
│   │   ├── chat/                 # Conversation, message, transaction proposals
│   │   ├── notification/
│   │   └── reminder/             # Backend logic only if truly needed
│   ├── realtime/                 # Socket.IO setup, auth, connection
│   ├── jobs/                     # Outbox claim/lease/retry infra + non-overlapping poll loop
│   └── routes/                   # Aggregate router or health endpoint
├── tests/                        # Integration/E2E and test helpers
│   ├── api/                      # HTTP integration with test dependencies, no DB
│   ├── integration/              # Separate DB integration on looply_test
│   └── helpers/                  # App factory, fixtures, connection guard
├── scripts/inspect-otp.cjs       # Separate Development CLI; not part of public build/API
├── README.md                     # Configuration, run, Backend Core verification
├── .env.example
├── package.json
├── tsconfig.json
├── vitest.config.ts              # Unit tests in src/
├── vitest.api.config.ts          # HTTP integration in tests/api/
└── vitest.integration.config.ts  # DB integration in tests/integration/
```

## Module Layout

Notification has management service, source services selecting recipients, management/outbox repositories, worker, presence, events; public composition at `modules/notification/index.ts`. Composition root connects presence with Chat producer and same Socket.IO gateway; Chat/Listing don't contain Notification persistence/management logic. Worker reuses `jobs/` poll loop.

```text
modules/<module>/
├── <module>.routes.ts            # Declare endpoints, middleware
├── <module>.controller.ts        # Receive request, return response
├── <module>.service.ts           # Coordinate business logic + rules
├── <module>.repository.ts        # Data access when needed
├── <module>.schema.ts            # Zod input validation
├── <module>.types.ts             # Module data types
└── *.spec.ts                     # Unit tests beside source
```

- Not every module needs every file. Complex modules split further by feature (`sessions/`, `otp/`, `conversations/`, `messages/`, `proposals/`...), keeping layering; never put whole module in one large file.
- Auth places Identity, Session, Credential, OTP services at module root, with `redis/`, `security/`, `providers/`, `http/` groups. `auth.module.ts` composes Auth components.
- User owns profile/relations, `deletion/`, avatar service, HTTP handlers. Media owns processor, object store, lifecycle metadata for avatar, Listing, Chat.
- Public interfaces at `modules/*/index.ts`. Composition root composes module-specific repositories/providers; cross-module business via public API. Username validation = User; credential/OTP/session = Auth. Shared keeps HTTP helpers, typed DTO middleware to controllers, principal shape, resource locking.
- `modules/user/username.ts` is a public entry for username rules, independent of service/HTTP/Auth. Auth imports it directly to avoid runtime cycle `auth.schema -> user/index -> UserService -> auth/index -> auth.schema`; other User business uses `user/index.ts`.
- Cleanup coordinator lives in `user/deletion/deletion.worker.ts`; never edits/deletes Chat Message or Chat Media. Calls public Auth/Media cleanup services in the same transaction completing User lifecycle. Media owns storage/asset cleanup; `jobs/` owns only outbox/lease/poll infra. Storage side effects outside transaction, recorded via media state/outbox for retry. Runtime gets separate lifecycle hooks for Redis/worker, never reads env; `server.ts` reads/validates config. HTTP tests with real DB live in `tests/integration/`; `tests/api/` remains Core HTTP tests without DB.

## Subsystem Details

- **Media:** `listing-media.service/repository.ts` for image primitives; `listing-manifest.service.ts` owns final membership/cover/detach/delivery; `listing-image.ts` decodes/creates renditions; `listing-upload.*` for HTTP upload/cancel. `media-cleanup-event.ts` dedupes outbox; `media-object-keys.ts` defines versioned renditions; `media-orphan-recovery.service.ts` reconciles local inventory with metadata. Public services export via `media/index.ts`; `features.ts` composes dependencies. `chat-media.service/repository.ts` reuses processor/storage, owns CHAT upload, Conversation scope, TEMP cleanup; no second image pipeline.
- **Chat:** `conversation.service.ts`, `message.service.ts`, `proposal.service.ts` share membership/session port in `chat-access.ts`. `chat.repository.ts` holds queries; `chat.dto.ts` creates safe projections; `chat-policy.ts` holds pure cursor/retention; `chat-retention.service.ts` revokes snapshots + coordinates cleanup. `chat.routes/controller/schema.ts` separates HTTP; `chat.validation.ts` keeps URL + raw parser checks before upload. `realtime/chat.gateway.ts` uses REST services and rechecks permission per emit. `chat.module.ts` composes internals; `chat/index.ts` is public entry.
- **Listing:** `acceptListingTransaction` via `listing/index.ts` owns state transition on Chat accept. Bootstrap attaches Socket.IO, Chat cleanup loop, Notification consumer. Runtime closes websocket before waiting HTTP shutdown. Reminder uses same Auth Redis lifecycle.
- **Listing files:** `listing.routes/controller/schema.ts` for CRUD/management. `listing.service.ts` owns permission, version, state, transaction. `listing.repository.ts` accesses Listing/Province, Conversation/Proposal evidence, Follow relations, outbox. `listing.dto.ts` serializes public fields; `listing-cursor.ts` My Listings keyset; `listing-search.ts` shared searchTitle normalization with discovery.
- **Listing discovery:** `listing-discovery.*` separates schema, controller, routes, service, repository. `listing-discovery-cursor.ts` binds query/viewer/scope/asOf/seed. Discovery uses public User predicates for SQL/Prisma and limits rows at DB before DTO. `listing-follow.service.ts` coordinates unique relationship via `listing.repository.ts`, reuses User→Listing locks + session port. Listing calls public `ListingManifestService` for media lifecycle. Unit tests beside module; HTTP/PostgreSQL tests in `tests/integration/listing-crud.test.ts` and `listing-discovery.test.ts`.
- **Reminder:** `modules/reminder/` places three profile-field policy + Redis opportunity in `reminder.service.ts`. Controller holds HTTP contract + empty body schema. Routes connect auth; public composition at `index.ts`. Module reads profile via `UserService.me` and uses public Auth middleware + same session lifetime. [Lifecycle and API](../api/REMINDER_DESIGN.md).
- **development/:** never mounted into Express app or Auth/User routes. `server.ts` creates loopback listener only with valid opt-in Development config; reader only reads Redis + compares fake delivery, never alters OTP flow. Config/listener reject Production; CLI not copied into `dist`. Details: [OTP inspector](../../backend/src/development/README.md).

## Ownership and Dependency Rules

- `routes → controller → service → repository`; thin controller, business in service, repository contains no HTTP rules.
- Module owns its data/business; other modules interact via public service/interface, never arbitrary internal repository access.
- Auth owns OTP/credential/session; User owns profile/follow/block; Listing owns listing/state; Chat owns conversation/message/proposal; Media owns file processing; Notification owns notifications.
- `shared/` contains only truly shared components; never a dumping ground for module business logic.
- Auth middleware never replaces resource ownership checks in service.
- Side effects (SMS, email, storage, socket) behind suitable interfaces for mocking/testing; never log passwords, OTPs, tokens.
- API, DB schema, actual structure must match approved requirements; migration changes must be data-safe.
- Unit tests beside module; integration tests use **separate** database; never destructive operations on dev/prod.
