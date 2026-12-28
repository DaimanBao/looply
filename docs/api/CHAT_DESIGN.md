# Chat — Implementation Design

Business source: [Chat requirements](../requirements/modules/CHAT_REQUIREMENTS.md). REST and Socket.IO share application services, PostgreSQL transactions, Auth session validation. Chat writes identifiers (not content) to outbox. Notification consumers + presence use [Notification design](NOTIFICATION_DESIGN.md); Reminder is not implemented.

## HTTP contract

All endpoints under `/api/conversations` require Bearer auth, ACTIVE User, `Cache-Control: no-store`. Client UUIDs identify resources but grant no access. Out-of-scope resources return 404.

| Method/path | Request | Response |
| --- | --- | --- |
| POST /conversations | `{type:'LISTING',listingId}` or `{type:'DIRECT',userId}` | 200 Conversation (created/reused) |
| GET /conversations | `limit=30` (1-50), `after?`, `group?=DIRECT/LISTING`, `listingId?` | `{data, pagination:{nextCursor}}` |
| GET /conversations/{conversationId} | — | 200 Conversation |
| DELETE /conversations | — | 204, hides all Conversations from caller's Inbox; peers keep history; new message restores |
| DELETE /conversations/{conversationId} | — | 204, hides only caller's Inbox |
| GET /conversations/{conversationId}/messages | `limit=30` (1-50), `after?` | Newest page first, keyset createdAt/id |
| POST /conversations/{conversationId}/messages | `{requestId,content?,imageMediaId?}` | 200 Message; same-payload replay returns original; different payload → 409 |
| PUT /conversations/{conversationId}/read | `{messageId}` | 204, monotonic cursor; also marks delivered |
| PUT /conversations/{conversationId}/delivered | `{messageId}` | 204, client delivery receipt; monotonic cursor |
| POST /conversations/{conversationId}/proposals | `{requestId,kind,proposedPrice?}` | 200 Message TRANSACTION_CARD |
| PATCH /conversations/{conversationId}/proposals/{proposalId} | `{status:'ACCEPTED'/'REJECTED'}` | 200 Message; same result idempotent, different → 409 |
| POST /conversations/{conversationId}/images | raw image octet-stream ≤10 MiB | 201 `{id,expiresAt}` TEMP CHAT bound to Conversation |
| DELETE /conversations/{conversationId}/images/{mediaId} | — | 204, cancel uploader's TEMP |
| GET /conversations/{conversationId}/messages/{messageId}/image | — | Private WebP for TEXT image |
| GET /conversations/{conversationId}/messages/{messageId}/snapshot | — | Private WebP cover snapshot; expired → 404 |

Validation 400; missing/invalid session 401; Block, self-action, wrong proposal role 403; missing resource 404; pending slot/state/lease/requestId conflicts 409; oversized payload 413; invalid image 415; storage failure 503. Text 1-50 Unicode code points after trimming; images may have no text. Price positive integer string ≤15 digits. Proposal kinds `LISTED_PRICE`, `NEGOTIATED_PRICE`, `EXCHANGE_CONTACT`; server snapshots price/type/unit/title/cover. Conversation participants expose `userId,displayName,status,avatarUrl`; deleted accounts and missing avatars return `avatarUrl:null`.

## Realtime contract

Socket.IO 4, namespace `/chat`, auth `{token: accessToken}`. Origin must match Auth config. Middleware authenticates handshake; each event and socket emission rechecks token/session. Never restore socket rooms bypassing auth; never accept room/userId/senderId from clients.

Client events: `conversation.join` `{conversationId}`, `message.send` `{conversationId,message:MessageInput}`, `conversation.read`/`conversation.delivered` `{conversationId,messageId}`. Ack `{ok:true,data}` or `{ok:false,error:{code,message}}`; strict input, payload limit 64 KiB. Server `chat.changed` `{conversationId}` is only reload signal after commit; no preview content. Join authorization from participant membership; every client of a participant receives invalidation after commit. Reconnect re-authenticates, reloads Inbox + history from REST. Delivery receipts client-confirmed, not inferred from emit. Retries preserve requestId/payload. Socket is not a durable data source. Deploy one Backend process for MVP; no multi-process fanout/exactly-once delivery.

## Locking, Lifecycle, and Snapshots

Lock order: User (sorted) → Listing if present → Conversation → Media → Snapshot. History reads allow inactive/blocked counterpart; caller must remain ACTIVE. Creating new content requires both users ACTIVE and no Block. Existing Conversations allow TEXT with HIDDEN/DELETED Listing; proposals processed only while ACTIVE. Unhide both participants on new Message; never delete history. Inbox supports group/Listing filters. Read/delivered cursors use createdAt/id, never move backward, reject Message from another Conversation. Constraint allows only one PENDING Proposal; accepting SALE/EXCHANGE hides Listing + increments version; RENT remains ACTIVE.

Snapshots follow [database design](../database/CHAT_SNAPSHOT_DESIGN.md): reserve before copy, then recheck lease/version/cover/block/session/pending in publishing transaction. Copied files separate, don't share Listing lifecycle. Images expiring by UTC month revoked before new activity (cannot be revived); delivery rechecks after reading storage. Worker revokes then physically deletes idempotently; tombstones prevent retries/crashes/late writes restoring read access.

Implementation: `backend/src/modules/chat/`, public Media/Listing adapters, `frontend/src/app/features/chat/`. Feature progress: [checklist](../requirements/FUNCTIONAL_REQUIREMENTS.md); evidence: [Database Integration Tests](../archive/INTEGRATION_TESTS.md), [Frontend README](../../frontend/README.md#chat-module). p95, browsers beyond Chrome, live S3, multi-process Backend fanout not accepted.

## Requirements Traceability

| ID | Primary implementation | Verification |
| --- | --- | --- |
| CHAT-001/002 | ConversationService + unique constraints | Concurrent creation + both Conversation types |
| CHAT-003/004/015 | ConversationService, Angular Inbox/Conversation | API membership/cursor, Chrome Inbox grouped by Listing, reload, account switching |
| CHAT-005 | Participant.hiddenAt, MessageService.restore | One-sided hide, replay doesn't restore, new message restores |
| CHAT-006/007/008/009 | MessageService, ChatMediaService, gateway, Angular state | HTTP/Socket.IO, images, cursor 30, delivered/read, Block/IDOR, stale responses |
| CHAT-010/011/012/013/014/016 | ProposalService, Listing adapter, snapshot/retention | SALE/RENT/EXCHANGE, pending slot, immutable snapshot, atomic accept/cycle, copy/rollback/expiry/cleanup failures |
| CHAT-017 | Outbox + Notification consumer/UI | Grouping, presence, badge/toast, navigation per [Notification design](NOTIFICATION_DESIGN.md) |
