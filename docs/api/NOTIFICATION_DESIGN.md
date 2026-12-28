# Notification — MVP Implementation Design

Business source: [Notification requirements](../requirements/modules/NOTIFICATION_REQUIREMENTS.md). Notification owns API, outbox consumer, persistence, UI; Chat/Listing only write events in business transaction. No broker, second Socket.IO server, or Reminder consumer.

## HTTP contract

All `/api/notifications` endpoints require Bearer auth, current session, ACTIVE User, `Cache-Control: no-store`. Operate only on caller's data; other resources → 404.

| Method/path | Request | Response |
| --- | --- | --- |
| GET /notifications | `limit=30` (1–50), `after?` | `{data:Notification[],pagination:{nextCursor},asOf}` |
| GET /notifications/unread-count | — | `{count}` |
| PUT /notifications/read-all | `{through: ISO timestamp}`; preserve list `asOf` | 204 |
| PUT /notifications/{notificationId}/read | `{expectedEventId:UUID|null}` from item | 204; 409 if new event exists |
| DELETE /notifications | — | 204, idempotent soft delete all caller's notifications; preserves source data |
| DELETE /notifications/{notificationId} | — | 204, idempotent soft delete |
| GET /notifications/{notificationId}/target | — | `{conversationId,messageId:null|UUID}` or 404 if target unavailable |

Notification DTO contains only `id,type,conversationId,listingId,proposalId,latestMessageId,lastEventId,isRead,createdAt,updatedAt`; no message content, sender name, storage key. Existing types: MESSAGE, LISTING_UPDATED, TRANSACTION. Validation 400; session 401; resource/target not owned/unavailable 404; changed event boundary 409. Never accept recipient from client.

Keyset `(createdAt DESC,id DESC)` account-bound, independent of boundary row still existing. Grouped notifications keep createdAt stable to avoid missing a page; update updatedAt/latestMessageId. Read/delete don't modify Chat read cursor. `asOf` = recipient event boundary, not client clock: consumer holds recipient lock, writes `updatedAt = max(PostgreSQL clock, max(updatedAt)+1 ms)`. GET reads max(updatedAt), or epoch if no rows. Read/delete preserve updatedAt; read-all processes only `updatedAt <= through`, doesn't advance boundary. Same-millisecond bursts distinguishable; read-all misses no captured row and consumes no later event.

## Outbox, Concurrency, and Lifecycle

Consumer claims only `chat.message.created`, `chat.proposal.resolved`, `listing.updated` via SKIP LOCKED, leases, attempts. Transaction writes Notification + ProcessedEvent + outbox completion together; attempt fencing prevents old worker committing. On failure, retry with backoff without logging exceptions/payloads. Lock User in order, then recipient Notification; producers don't depend on consumer. Recheck User ACTIVE, bidirectional Block, membership, referenced DB data. Listing edits capture conversationIds under Listing lock into outbox in same tx; notify only contacts with Conversation at edit time, not owner/follower; each version has eventKey. Older Listing events without conversationIds use createdAt as compatibility boundary. Proposal cards create TRANSACTION for owner; resolution notifies proposer. TEXT/images create MESSAGE for counterpart.

At most one unread/undeleted MESSAGE per recipient/Conversation via existing partial unique constraint. Old events never move latestMessageId backward; ProcessedEvent prevents replay even after soft delete. After read/delete, new message creates new notification. Notifications never expire automatically, distinct from Chat unread state. Post-commit realtime is invalidation only; emit failure doesn't undo successful transaction.

## Presence and Realtime

Reuse `/chat` namespace, same Socket.IO server, per-event/emit auth. Client `conversation.view {conversationId,viewing:boolean}` requires membership; send heartbeat every 10s while Conversation page + tab visible. Server tracks per socket, expires after 35s, clears on leave/disconnect, rechecks session when presence used. With multiple tabs, one valid viewing tab suffices. Never infer presence from online/join. Chat captures suppress flag in outbox when sending TEXT; delayed worker doesn't use presence at processing time. Suppress applies only to MESSAGE, doesn't block transaction notifications. No previews included. Server `notification.changed {notificationId:null|UUID}` sent only to sockets with correct recipient session. Read/delete mutations send null (no toast); consumer sends id for new event (toast). Client reloads REST, dedupes, drops responses for old accounts; reconnect/focus resync shows no old toasts. MVP uses one Backend process; no multi-process presence/fanout.

## Database

Use existing Notification/OutboxEvent/ProcessedEvent + constraints; no new migration. Deleting Notification never deletes business data. Always recheck target participant + caller ACTIVE.

## Traceability and Limitations

NOTI-001/002/003 belong to source service + consumer; NOTI-004/005/008/009/010 to NotificationService + API; NOTI-006/007 to Angular center/list + Chat target navigation. Older cards load via existing keyset history, cancel on route/identity changes, highlight after render. Commands/evidence: [Backend](../../backend/README.md#notification-module), [Frontend](../../frontend/README.md#notification-module), [integration tests](../archive/INTEGRATION_TESTS.md#notification-module--20112026). Repository had no separate SRS/NFR at implementation time; compare module requirements, schema, existing API without inventing p95 commitments. Browsers beyond Chrome, multi-process Backend fanout/presence, exactly-once realtime delivery not accepted.
