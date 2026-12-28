# Looply — Notification Module Requirements (Academic Phase 1)

## 1. Scope
Notification stores, displays, manages personal notifications for signed-in users. Supports Chat + Listing events and realtime updates while recipient uses website. API/DB design + realtime transport technology out of scope.

## 2. Feature List

| ID | Feature | Requirement |
|---|---|---|
| NOTI-001 | New message notification | Create notification for message recipient, not sender; no message preview; navigate to Conversation; limit bursts of duplicate notifications in same Conversation. |
| NOTI-002 | Listing edit notification | When owner confirms edit to Listing with existing Conversation, notify people with related Conversation; never notify Listing-only followers or editor. |
| NOTI-003 | Transaction notification | Notify Listing owner of new proposal; notify sender when accepted/rejected; create only after event succeeds; navigate to related Conversation/card. |
| NOTI-004 | Notification list | Show current account's notifications newest first; distinguish read/unread; never expire automatically. |
| NOTI-005 | Unread count | Show unread count on bell icon; update on new notification, read, deletion. |
| NOTI-006 | Toast notification | While user on website, show toast for new event + dismiss after few seconds; dismissal doesn't mark read/remove from list. |
| NOTI-007 | Navigation | Clicking opens Conversation, transaction card, or related Listing/Conversation per access rights; mark notification read; handle unavailable targets appropriately. |
| NOTI-008 | Mark as read | Mark individual notification for current account; don't change source business data. |
| NOTI-009 | Mark all as read | Mark all unread notifications for current account. |
| NOTI-010 | Delete notification | Remove an individual notification or all own notifications from personal list; don't delete message, Listing, proposal, or source event. |

## 3. Business Rules

1. **Recipient and access:** Each notification belongs to a specific recipient. Only signed-in users view/manage own notifications. Backend checks authorization on read, mark, delete; never notify actor about own action.
2. **Supported events:** New message; Listing edit with related Conversation; new, accepted, rejected transaction proposal. Transaction notifications reflect Chat proposal state only, not payment/deposit.
3. **Storage and state:** New notifications **unread**; after processing **read**. Notifications don't disappear over time; offline recipients see them after signing in again.
4. **Realtime and toast:** While recipient has website open, update list/unread count + show toast. Auto-dismiss doesn't change read state.
5. **Navigation:** Message notifications open Conversation; transaction notifications open Conversation containing card; edit notifications open related Listing/Conversation per access. If target unavailable, show appropriate message instead of error page.
6. **Deduplication:** Limit bursts of similar notifications from one Conversation while ensuring users know about new activity.
7. **Consistency:** Create notifications only for successful business events. Realtime delivery failure must not alter completed Chat/Listing result.
8. **Integration:** Chat + Listing emit events; Notification stores, displays, navigates, manages. Target access always follows current permissions.

## 4. General Processing Flow

1. Chat/Listing emits valid event.
2. Backend determines recipient per business rules.
3. Store unread notification for recipient.
4. If recipient using website, update unread count realtime + show toast.
5. Recipient views it, opens related content, marks read, or deletes.

## 5. Out of Scope for Academic Phase 1

- Web Push/OS notifications when website closed; email/SMS for Chat/Listing events.
- Notifications for following/unfollowing users/Listings, profile changes, new posts.
- Payment, deposit, dispute notifications; complex per-event notification preferences.

**Total: 10 features (`NOTI-001` through `NOTI-010`).**

> **Progress tracking:** See [FUNCTIONAL_REQUIREMENTS.md](../FUNCTIONAL_REQUIREMENTS.md). This file describes business requirements only, not implementation status.
