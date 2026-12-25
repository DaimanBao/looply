# Database Design for Listing Card Snapshots in Chat

> Independent image retention for 12/24 months was **approved** in [Chat requirements](../requirements/modules/CHAT_REQUIREMENTS.md#6-historical-snapshots-and-image-retention--approved). Design implemented in `feat/chat-module`, migrations `0006_chat_module` and `0007_chat_reservation_version`; applied only to `looply_test` in that task. API/realtime details: [Chat design](../api/CHAT_DESIGN.md); evidence: [integration tests](../archive/INTEGRATION_TESTS.md).

## 1. Comparison and Recommended Option

| Option | Integrity and Prisma | Authorization/retention/cleanup | Storage and scalability |
|---|---|---|---|
| Fields directly on Message | Fewer relations but many nullable fields + CHECK by MessageType; mixes TEXT + card data | Through Message→Conversation; staging/expiry still need separate metadata; immutable text hard to separate from image lifecycle | Still needs separate image copy; Message grows as cards expand |
| **Dedicated ListingCardSnapshot model, 0..1–1 Message after publish** | One model with own FK/unique/check; preserves `Message.imageMediaId` meaning for TEXT images | Through Conversation participant; stage/copy/retire separate from Message; one row tracks one independent image file | Storage copy per card, no physical dedup; fits Modular Monolith scope |
| Snapshot + shared MediaObject/reference tracking | Adds object/reference model + FK + reference locking/counting; multiple writers | References independently revocable; delete only when all references expire; authorization can't be inferred from object ID | Saves copies for repeated cards, complicates reference races/cleanup; no measured need yet |

Choose second option. Never reuse `Message.imageMediaId` (current CHECK prohibits TRANSACTION_CARD with imageMediaId); never assign purpose CHAT to a MediaAsset attached to Listing (purpose CHECK prohibits). Never alter CHECK constraints to work around snapshots. Each snapshot owns **one unique private object key**, no shared file/hardlink with cover/another snapshot. Unique key enforces this; if dedup added later, design reference table + lock every reference before deletion, not best-effort counts.

## 2. Model for Chat Implementation

Executable + design schemas have 18 models. Two Chat migrations add components below; history `0001`–`0005` unchanged:

| Component | Proposed data/constraints |
|---|---|
| ListingCardSnapshot.id | Server UUID; private key generated from UUID, never exposed via API |
| messageId | Nullable UUID during staging, UNIQUE, FK Message RESTRICT; on publish requires Message in same Conversation with type TRANSACTION_CARD |
| conversationId/listingId | Required FK RESTRICT to Conversation/Listing; listingId unchanged when Listing scrubbed; service tx verifies Conversation.listingId matches |
| title/type/listedPrice/rentalUnit | Title at send time (varchar150); ListingType; Decimal(15,0)?; RentalUnit?; CHECK requires finite positive price for SALE/RENT, unit for RENT, null price/unit for EXCHANGE; text immutable after publish. Proposed price/resolution remains in TransactionProposal (no second editable price source) |
| createdAt | Server reservation timestamp for orphan staging; not send time |
| sourceMediaId/sourceListingVersion | Nullable FK MediaAsset RESTRICT + positive Int while PREPARING, protecting source during copy/version recheck; cleared when AVAILABLE/REVOKED. Don't retain source reference permanently |
| snapshotCreatedAt | Nullable during staging; on publish set to server-written Message.createdAt, never client timestamp; immutable |
| imageStorageKey/imageSizeBytes | Private UNIQUE key, positive BigInt while AVAILABLE; fixed MIME `image/webp` → no imageMimeType column. No storage URL in DTO. Keep key internal through retries until physical deletion succeeds |
| imageState | Separate enum PREPARING, AVAILABLE, REVOKED, DELETED; PREPARING has no messageId/snapshotCreatedAt; AVAILABLE has both; REVOKED/DELETED allow failed staging without Message |
| imageRevokedAt/imageDeletedAt | Nullable server timestamps; REVOKED has revokedAt; DELETED has both; never transition REVOKED→AVAILABLE. Don't delete text when retiring image |
| Conversation.lastActivityAt | Explicit new Timestamptz for retention, server-only; don't reuse updatedAt/lastMessageAt (reads/housekeeping + proposal resolution differ) |

No persisted `retentionExpiresAt`; calculate from snapshotCreatedAt + Conversation.lastActivityAt. Add indexes only for required unique/FK identity + worker's actual query plan; no spare performance indexes. Existing data: backfill lastActivityAt from max(Message.createdAt, Proposal.resolvedAt, Conversation.createdAt). Never create historical image/text snapshots from current cover/title; past can't be accurately reconstructed. Old cards without snapshots need clear placeholder/legacy-unavailable DTO, not fabricated historical images; review migration/backfill before applying if real data exists.

## 3. Publish and Rollback

1. Chat uses server clock + transaction locking User (both, sorted)→Listing→Conversation→source Media; recheck active/session/block/type/version/cycle/cover validity. Create PREPARING snapshot row with captured text/source version + generated image key, commit. Never create Message/PENDING proposal before copy completes; never return card to client.
2. Outside DB transaction, Media copies **current thumbnail bytes** to separate object (not current cover pointer/key). Copy has bounded deadline; source may detach after prepare tx, so missing file must fail/retry, never send wrong image. Source cleanup must check unexpired PREPARING snapshot reservations to prevent deletion during valid copy; reservation stores nullable sourceMediaId FK in snapshot, clears on publish/revoke. Staging field added by Chat migration; shared User/Listing/Media locks serialize reservation/claim. Don't snapshot full raw image/sensitive metadata when thumbnail suffices for card render.
3. Second transaction uses same lock order, then locks snapshot row; rechecks reservation not revoked, session/Block, Listing version/cover/type/price/cycle unchanged, unique requestId + pending slot valid. If anything changed, cancel staging + require new retry (never use stale snapshot). Create TransactionProposal, Message, AVAILABLE snapshot link in same tx; set `snapshotCreatedAt=Message.createdAt`, update lastActivityAt, clear sourceMediaId. Replaying requestId with same payload returns old card without second image/snapshot; losing race cleans extra copy via REVOKED staging row.
4. If storage/tx fails, PREPARING has technical lease 15 min from createdAt and image not served. Worker rechecks under Conversation/Media locks; after lease expiry marks REVOKED + enqueues cleanup, commits, then deletes. Copy running past deadline can't publish; writer removes late-written files; orphan reconciliation detects by key/row. PG rollback doesn't roll back storage.

Publish must explicitly check `imageState=PREPARING` **and** `createdAt + 15 minutes > decisionNow` after acquiring all locks; don't only check whether worker set REVOKED. `sourceMediaId` + source version must still match reservation; if lease expired, revoke/release source reference/queue cleanup even if worker hasn't run. Finalization test waiting on lock past lease boundary must fail and create no Message/proposal/card with file being cleaned up.

## 4. Activity, Retention, and Read Access

Policy source: Chat requirements. Implementation: `lastActivityAt` advances by server time only when **new user message commits** (TEXT/image/card) or **proposal transition to ACCEPTED/REJECTED commits**; idempotent retries, read/view/image download/mark-read, participant hide/unhide, workers, notification/system events don't advance it. If no content, use Conversation.createdAt. Never use client time; under Conversation lock, update monotonically to max(current, now). Technical locks don't refresh activity.

`retentionExpiresAt = min(addCalendarMonthsUTC(conversationLastActivityAt,12), addCalendarMonthsUTC(snapshotCreatedAt,24))`. Calendar months use UTC, preserve hour/minute/second/ms, clamp to last day of month (29/02→28/02 if target year non-leap); month ≠ 30 days. `now >= expiresAt` = expired. Inject clock for service/tests; one consistent now within transaction.

Read decision time **after acquiring all protective locks**. In PostgreSQL use `clock_timestamp()` at decision point, not `now()`/`CURRENT_TIMESTAMP` (fixed at tx start), to check expiry after lock wait. Use same decisionNow to retire images at old expiry, record new activity, timestamp published Message/snapshot; recheck lease + expiry if work takes time before final mutation. Fake-clock tests must cover request starting before expiry but acquiring lock after expiry. Delivery uses fresh clock value for final authorization check, not request start time.

Prevent expired image revival on message arrival before worker: before each activity write, under same Conversation lock, **retire AVAILABLE snapshots whose old expiry <= now**, then advance lastActivityAt; write REVOKED/outbox atomically. Never extend REVOKED/already expired image. Worker + activity use same lock; lastActivityAt can't bypass old expiry. Absolute cap remains snapshotCreatedAt+24 months.

Future Chat Media API allows only participants currently authorized to view history; current account gate applies. Block preserves history-read access under User/Chat rules, prohibits new content; DELETED uploader doesn't remove other participant's image. Participant.hiddenAt only hides that participant's Inbox; doesn't delete Conversation/reference or shorten other participant's retention. Never treat hiddenAt as destruction trigger.

At delivery start: check membership + imageState AVAILABLE + now<expiresAt; no public key/long-lived presigned URL/cache bypass. Cache-Control no-store. Card DTO returns `imageAvailable`/authenticated delivery path when valid, else placeholder; never expose key. Recheck permission/expiry after storage read before sending headers to stop read stalled past expiry; bytes already downloaded can't be revoked, copies outside server can't be recalled.

## 5. Revocation, Cleanup, and Account Deletion

- Worker processes bounded batches locking Conversation then snapshot (never request another User afterward); if User gate needed, acquire before Conversation per protocol. Recalculate expiry under lock; activity may have extended before expiry, so never delete from stale job timestamp. If expired or valid deletion request approved: write REVOKED + revokedAt + durable outbox in tx. Read access ends immediately by time condition even if worker hasn't run.
- After commit, Media deletes private object; missing object = success. Mark imageDeletedAt/state DELETED only after storage deletion; preserve snapshot text, message/proposal/Listing UUID. Retry after crash between deletion + marking is safe. Release PREPARING source reference when revoked; don't delete source Listing if still ATTACHED/held by another valid reservation.
- Valid deletion-request process is separate operational gate in User requirements: only authorized operator may revoke; no public endpoint, no automatic PII scan, never treat account deletion as proof all history must be erased.
- Account deletion cleans only separate Listing/profile files; must not select snapshot keys. Doesn't advance activity, reset retention clock, or auto-revoke other participant's image; expiry/valid requests still revoke per policy. Snapshot text not deleted with image; valid data-handling process may separately review text scope.

## 6. Tests and Migration Conditions

Fake clock: just before/at/after 12-month + 24-month boundaries, UTC leap day/end-of-month, activity before expiry extends but never exceeds cap; read/worker/retry/system event doesn't extend; activity after expiry doesn't resurrect. Cover membership, Block/history, one-sided hiddenAt, deleted uploader, raw key absent from DTO, expired image 404 before cleanup runs, delivery stalled across expiry, text retention.

Integration tests on actual looply_test cover publish/rollback/copy failure, idempotent requestId/pending slot, source cleanup vs PREPARING reservation, cover swap during copy, expiry/activity, cleanup retry/late writes, CHECK/FK/UNIQUE, legacy backfill. Commands/results: [Integration Tests](../archive/INTEGRATION_TESTS.md#chat-module--20112026). Snapshot migration **does not block** Listing image CRUD after schema deployment, but is required before running Backend with Chat worker. Apply to development/production through separate migration processes; never infer those environments' state from tests.
