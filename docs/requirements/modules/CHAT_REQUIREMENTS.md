# Looply — Chat/Conversation Module Requirements (Academic Phase 1)

**Scope:** 17 features (`CHAT-001`–`CHAT-017`). Business requirements only; defines no API, DB, or realtime technology.

## 1. Feature List

| ID | Feature | Requirement |
|---|---|---|
| CHAT-001 | Create Listing Conversation | One Conversation per contact–Listing pair; check existing before creation. |
| CHAT-002 | Create direct Conversation | One direct Conversation per user pair; no Listing attached. |
| CHAT-003 | List Conversations | Show Conversations user participates in. |
| CHAT-004 | View Conversation | View content, history, related info. |
| CHAT-005 | Delete Conversation | Soft-hide per user; show again automatically when new message arrives. |
| CHAT-006 | Send message | Text, emoji; at most one image/message, optionally with text. |
| CHAT-007 | Receive message | Send/receive in realtime. |
| CHAT-008 | Message status | Sent, delivered, read. |
| CHAT-009 | Message history | Initially load ~30 most recent messages; scroll up for more. |
| CHAT-010 | Contact at listed price | Send contact card for SALE/RENT at listed price; EXCHANGE uses exchange contact card. |
| CHAT-011 | Propose new price | SALE/RENT: send proposed-price card > 0, preserving rental unit for RENT. |
| CHAT-012 | Accept transaction | Listing owner accepts valid card; update Listing status by transaction type. |
| CHAT-013 | Reject proposal | Listing owner rejects price-negotiation card; never process rejected card again. |
| CHAT-014 | Proposal history | Store card, send-time price, resolution. |
| CHAT-015 | Inbox grouping | Listing Conversations: select Listing then contact; direct Conversations: separate group. |
| CHAT-016 | Listing information card | Show cover image, title, transaction type, price (if any), applicable status. |
| CHAT-017 | Message notification | New message generates notification without preview. |

## 2. Conversations and Authorization

- Only signed-in users can create/send/view their Conversations; no Conversation with self or transaction on own Listing.
- Listing and direct Conversations are separate types; direct Conversations have no transaction card.
- Deleting a Conversation hides it only for deleting participant + preserves other participant's history; new message restores it. Caller may hide all their Conversations at once with the same one-sided semantics.
- `HIDDEN` or `DELETED` Listing status doesn't prevent continued messaging in existing Conversation.
- When either participant Blocks the other, new messages/proposals forbidden while history retained. Unblocking allows continuation under current rules (Block management belongs to User).

## 3. Messages and Images

- Support text + emoji; **at most 1 image/message**, optionally with text; no video/other file types.
- Images ≤**10 MB**, format validation + optimization per Media module (JPG/JPEG/PNG/WebP).
- Send/receive realtime; show send time + status **sent → delivered → read**.
- Opening Conversation loads ~**30 most recent messages**; scroll up for more instead of loading full history.
- Academic Phase 1 excludes editing, recalling, deleting individual messages, typing status, online status.

## 4. Cards and Transactions

| Listing type | Contact card | Price negotiation | On acceptance |
|---|---|---|---|
| `SALE` | At listed price; owner has **Chấp nhận** button | Yes; **Chấp nhận / Không chấp nhận** buttons | Listing → `HIDDEN` |
| `RENT` | At listed price; owner has **Chấp nhận** button | Yes; **Chấp nhận / Không chấp nhận** buttons | Listing remains `ACTIVE` |
| `EXCHANGE` | Exchange contact card; owner has **Chấp nhận** button | No | Listing → `HIDDEN` |

- Contacting at listed price: user confirms intent before sending card. For negotiation, enter proposed price **> 0**; rental price preserves Listing's **day/month** unit.
- Each card snapshots required info at send time incl. listed + proposed prices (if any); later Listing/price edits don't change/invalidate old proposals.
- Proposal states: `PENDING`, `ACCEPTED`, `REJECTED`. Accepted/rejected cards can't be edited/cancelled/reprocessed; after rejection, contact can send new proposal.
- **At most one `PENDING` proposal per Conversation**. Conversation may contain multiple sequential transactions over time; never create new Conversation per transaction.
- Create/process proposals only while Listing `ACTIVE`. When `HIDDEN`, `PENDING` proposals **paused with state preserved**; resume when Listing returns `ACTIVE`. No `PAUSED` state.
- When Listing `DELETED`, never create/accept new proposals; retain cards + transaction history.
- For SALE/EXCHANGE, acceptance changes Listing → `HIDDEN` + pauses other pending proposals; owner may confirm reopening without losing accepted history. RENT acceptance doesn't auto-hide Listing.
- Backend verifies actor + latest state + processes acceptance consistently to prevent conflicting concurrent accepts.

## 5. Inbox, Notifications, and Scope

- Listing Inbox groups **Listing → contact**; direct Conversations appear separately.
- Listing information card identifies discussed item; proposal cards preserve send-time history independent of current Listing data.
- New message creates notification with icon/unread count + **no preview**; opening Conversation updates read state. Notification module handles marking/deleting notifications.
- No group chat, voice/video calls, video/other file sharing, message editing/recall, typing/online indicators, payment, deposits, dispute resolution.

**Module boundaries:** Chat manages Conversation, Message, transaction cards/proposals (no separate module in this scope); Listing manages Listings/status; Media processes files; User manages Blocks; Notification manages notifications.

## 6. Historical Snapshots and Image Retention — Approved

- Each sent card snapshots Listing ID, title, type, listed/proposed price if any, rentalUnit, cover image at send time; unchanged after Listing edits, cover changes, HIDDEN/DELETED, account deletion. Snapshot text immutable in normal business flows; image lifecycle independent of Listing.
- Retain image until earlier of **12 months from Conversation's last activity** and **24 months from snapshot creation**. Activity = only newly committed user content (TEXT/image/card message) or committed proposal transition to ACCEPTED/REJECTED. Idempotent retry isn't new activity. Reading/opening Chat, image download, mark-read, hiding Conversation, workers, system events don't extend retention. Defines retention activity without changing existing Chat features.
- Month = UTC calendar month with end-of-month clamping, not 30 days. Expired/revoked image can't be revived by later activity; absolute cap unchanged. Use server time, not client time.
- Stop serving image via API immediately at expiry + show placeholder even if cleanup hasn't run. Physically delete post-commit via retrying worker; don't promise immediate deletion. Snapshot text not auto-deleted with image.
- Only users authorized to view Conversation can read image; never expose storage key/file path. If file shared, track every reference + delete only after all valid references gone. Current technical design chooses separate copy per card to avoid shared-file lifecycle.
- Soft-deleting Conversation for one person doesn't delete other's history. Account deletion doesn't auto-destroy image needed by other participant or reset retention. Valid data-deletion request may revoke early via separate process; never scan PII automatically.
- Retention independent of **30-day account deletion wait** + **backup retention**. Never keep images indefinitely just because Conversation once existed.

Model/authorization/copy/reference tracking + time-based tests: [snapshot design](../../database/CHAT_SNAPSHOT_DESIGN.md); HTTP/realtime contract: [Chat API](../../api/CHAT_DESIGN.md). Acceptance status follows feature checklist, not inferred from requirements docs.

> **Progress tracking:** See [FUNCTIONAL_REQUIREMENTS.md](../FUNCTIONAL_REQUIREMENTS.md). This file describes business requirements only, not implementation status.
