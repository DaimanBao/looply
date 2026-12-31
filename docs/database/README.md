# Database Design — Looply Academic Phase 1

## Documents
- [`schema.prisma`](schema.prisma): **consolidated logical design** for PostgreSQL / Prisma 7.10.1 (20 models), covering Auth, User, Listing, Media, Chat/Transaction, Notification/Outbox, System/User Settings.
- [`SCHEMA_REVIEW.md`](../archive/SCHEMA_REVIEW.md): cross-table constraints, concurrency, migrations, required tests.
- [`postgres_constraints.reference.sql`](postgres_constraints.reference.sql): reference SQL CHECK/index, not approved migration.
- [`INTEGRATION_TESTS.md`](../archive/INTEGRATION_TESTS.md): scope, safe execution, results, remaining issues.
- [`CHAT_SNAPSHOT_DESIGN.md`](CHAT_SNAPSHOT_DESIGN.md): independent card snapshots, 12/24-month image retention, authorization, Chat migrations `0006`/`0007`.
- [Listing/Media design](../api/LISTING_MEDIA_DESIGN.md): lifecycle, locking, search/cursors, implementation plan; [migration preparation](../archive/SCHEMA_REVIEW.md#chuẩn-bị-listingmedia) deployed as `0005` on looply_test, not applied to dev/prod.

## Status and Source of Truth

**User role — 31/12/2026:** `0009_user_role` added enum `UserRole` (`USER`/`ADMIN`) and `users.role` default `USER`. After verifying actual targets and existing `0001`–`0008`, migration was applied to `looply_dev` and `looply_test`. Existing users stay `USER`; promote an administrator explicitly when needed.

**Settings — 28/12/2026:** `0008_settings` added `system_settings` (seed 5 listing limits), `user_settings` (theme/language/notifications, cascade by User), and supporting enum/CHECK. After verifying actual targets and existing `0001`–`0007`, migration was applied to `looply_test` and `looply_dev`; `npm run seed:provinces` upserted the 5 settings defaults on both. Full integration suite on `looply_test`: **36 files / 600 tests PASS**. Seven historical migrations remain unchanged.

**Chat — 20/11/2026:** `0006_chat_module` and `0007_chat_reservation_version` applied after verifying URL + `current_database() = looply_test`. Added `ListingCardSnapshot`, `Conversation.lastActivityAt`, delivered cursor, CHAT upload scope. Migration backfilled activity from real history, created no fake snapshots from current Listing, has rollback integration test on old schema. Dev/prod not migrated in Chat task. Phase verification below is historical evidence; current test state = nine migrations.

`docs/database/schema.prisma` is consolidated logical design. Executable schema: [`backend/prisma/schema.prisma`](../../backend/prisma/schema.prisma); migration history: [`backend/prisma/migrations/`](../../backend/prisma/migrations/). Migrations `0008_settings` and `0009_user_role` are verified/applied on `looply_test` and `looply_dev`; earlier historical evidence on `looply_test` covered `0001_init`–`0007_chat_reservation_version`. Read-only preflight 20/11/2026 confirmed dev `looply_dev` had `0001`–`0005`; `0006`–`0009` were applied per task evidence with explicit target checks. Passing schema tests ≠ feature acceptance.

Official requirements in `../requirements/modules/`. Reference SQL not fully aligned with executable migrations (esp. CHAT media, image messages, NULL checks); never use as migration substitute.

Old `schema_auth_user.prisma` was a **stage draft**, removed from active docs to avoid conflicting schema sources. Never run `db push`, `migrate reset`, or reference SQL against dev/prod. New project init: review schema, check Prisma 7 config, validate, generate migration, test separate DB.

## Database Environments

Local PostgreSQL 17 runs in Docker via [`compose.yaml`](../../compose.yaml); dev machine connects `localhost:5435` → container port `5432`. Prisma ORM **7.10.1** uses [`backend/prisma7.config.ts`](../../backend/prisma7.config.ts).

Compose uses existing external volume `looply-rebuild_postgres_data` to retain data after workspace rename. Volume must exist before Compose starts; never create replacement, delete, or reinitialize if missing. Inspect read-only via `docker volume inspect looply-rebuild_postgres_data`. Does not run migrations/change DB.

| Environment | Database | Backend connection variable | Purpose |
| --- | --- | --- | --- |
| Development | `looply_dev` | `DATABASE_URL` | Backend development; not for DB integration tests |
| Testing local | `looply_test` | `TEST_DATABASE_URL` | Separate test DB on same local Docker PostgreSQL; tests verify actual DB and roll back data |

CI uses separate PostgreSQL service on runner; database also named `looply_test`, data/connection independent of local. See [`workflows/CI.md`](../workflows/CI.md). Credentials only in local env config/execution env; never in docs.

### Initialize Local Development

From root, create Compose `.env` from [`.env.example`](../../.env.example), set local password. New machine without PostgreSQL volume: create declared volume `docker volume create looply-rebuild_postgres_data`; reuse existing volume if it contains data.

```powershell
docker compose up -d --wait postgres redis
docker compose ps
```

Check port + actual DB in SQL connection (`SELECT current_database();`), then continue [Backend configuration and migration](../../backend/README.md#cấu-hình-và-chạy). For `looply_test`, create separate test DB + follow [local test guide](../testing/LOCAL_TEST_GUIDE.md).

**Development verified 12/11/2026:** `DATABASE_URL` + `SELECT current_database()` both confirmed `looply_dev`. `0001_init`, `0002_fix_media_duration`, `0003_reject_nan_prices` applied with Prisma Migrate Deploy; history/checksums valid, all 17 application tables exist, constraints/indexes valid, Prisma validate PASS. No integration tests run on Development. Production is separate env; local results don't establish production status.

## Auth + User Schema Preparation

Migration [`0004_auth_user_preparation`](../../backend/prisma/migrations/0004_auth_user_preparation/migration.sql) prepares DB for five approved change groups; doesn't implement features:

- `User.email` no longer globally unique. `uq_user_verified_email` partial unique expression index limited to `emailVerifiedAt IS NOT NULL`; CHECK requires email only when verification timestamp exists. Unverified declaration doesn't reserve ownership.
- Index compares lowercase values after trimming whitespace set used by JS `trim()` (incl. tab/newline/Unicode whitespace), preserving dots/`+suffix`. Future service must store `email.trim().toLowerCase()` and atomically invalidate conflicting declarations; index doesn't rewrite values/clean declarations. No Prisma preview feature; SQL migrations manage expression indexes/CHECK. Email no longer `findUnique` key in Prisma Client; future repository must explicitly query verified ownership.
- Username CHECK exactly `^[a-z0-9_]{3,30}$`, uniqueness retained. `usernameChangedAt` nullable, no index/fabricated backfill; service enforces cooldown per [User requirements](../requirements/modules/USER_REQUIREMENTS.md).
- `UserStatus` exactly `ACTIVE`, `PENDING_DELETION`, `DELETING`, `DELETED`; add `status` default `ACTIVE` + nullable `deletionRequestedAt`. CHECK: ACTIVE no timestamp; PENDING_DELETION/DELETING require one; DELETED may retain/clear during anonymization. CHECK doesn't enforce transition order; service must use conditional updates.
- `displayName` `varchar(60) NOT NULL` CHECK 1–60 Unicode chars (`char_length`); don't rewrite existing data.

Migration locks User table in transaction, preflights normalized verified email + Display Name, creates new unique index before dropping old. On conflicting/invalid data stops without UPDATE/DELETE on User. Lock may block table access during index creation; choose suitable time for substantial data. Never modify three historical migrations.

Preserve all 17 models, relations/FKs, AuthSession, GoogleAccount, Follow/Block, Province, OtpChallenge. No job/token history/re-auth table/spare indexes. Schema + Auth/User evidence in [INTEGRATION_TESTS.md](../archive/INTEGRATION_TESTS.md); server never auto-applies migrations.

## Auth/User and Catalog Implementation

Auth/User task authorized applying `0004` to development after preflight. Verified actual target `looply_dev`, three prior migrations/checksums, 0 normalized email conflicts, 0 invalid Users before deployment; only `0004_auth_user_preparation` applied, no UPDATE/DELETE on User. No new migration/schema modification/production access. DB integration tests limited to `looply_test`.

`npm run seed:provinces` (or `prisma db seed --config prisma7.config.ts`) upserts 34 code/name values per [Decision 19/2025/QD-TTg, Appendix I](https://chinhphu.vn/?classid=0&docid=214409&pageid=27160), effective 01/07/2025; compare against [government-published code table](https://baochinhphu.vn/chi-dao-dieu-hanh-cua-chinh-phu-thu-tuong-chinh-phu-ngay-4-7-2025-1-102250704190956567.htm). Source catalog `backend/src/modules/user/province-catalog.ts`. Preserve UUIDs referenced by FKs, never delete other codes; script rejects production and verifies actual DB before writing. Catalog seeded on development; idempotency test runs in separate rollback transaction.

Auth mutations use transactions/advisory locks on User; email ownership uses normalized-email lock + partial unique index; OTP/re-auth use separate atomic Lua ops in Redis. Never use `OtpChallenge` for new OTPs or drop old table. Outbox contains only identifiers/timestamps for account/media cleanup, no plaintext credentials/OTP/profile snapshot. Cancellation marks old jobs processed; worker verifies claim/state before DELETING so stale jobs can't affect new request.

User UUID retained in tombstone; valid random technical username replaces old username. Profile + credentials cleaned in final transaction; PostgreSQL FK RESTRICT preserves Chat history. Storage deletion must succeed before DELETED; Chat Media never selected for cleanup. No backup/restore infra/independent deletion-state source; reopening policy/conditions in [User requirements](../requirements/modules/USER_REQUIREMENTS.md#backup-and-restore), can't be inferred from outbox in same backup.

## Technical Items to Confirm or Implement

- 1–5 images/Listing + exactly 1 required cover need service + transaction/locking. Migration has partial unique index limiting ≤1 cover and ≤1 undeleted video; Message has one image field + UNIQUE prevents asset reuse across messages. Prisma schema alone doesn't express all rules.
- Chat images use `MediaAsset` with `purpose=CHAT` + `Message.imageMediaId`; proposals have `listedPriceSnapshot` retaining send-time price. Ownership, Message Media type, snapshot preservation need service logic; DB tests don't replace business tests.
- `MediaAsset` currently links to Listing, avatar, or Message; ensure ownership + upload-state checks + orphan-file cleanup.
- After `0002_fix_media_duration`, CHECK requires VIDEO integer `durationSeconds` 1–180s + IMAGE NULL. Prisma still uses `Int?` because one column serves both; CHECK enforces media-type requirement.
- After [`0003_reject_nan_prices`](../../backend/prisma/migrations/0003_reject_nan_prices/migration.sql), all three Decimal price columns reject NaN. Price/transaction type/rental unit/status + snapshot nullability unchanged. [`migration_lock.toml`](../../backend/prisma/migrations/migration_lock.toml) locks provider `postgresql`.
- `Notification`/`OutboxEvent`/`ProcessedEvent` used by Notification consumer for grouping, idempotency, lease/retry; no migration needed. Partial unique unread MESSAGE, eventKey, receipt unchanged. Concurrent read boundary in [Notification design](../api/NOTIFICATION_DESIGN.md).
- `Reminder` only checks profile per session; no separate table in current scope.
- SMS/object storage providers undecided; DB design selects no provider.
