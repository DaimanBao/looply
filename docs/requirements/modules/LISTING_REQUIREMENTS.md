# LISTING REQUIREMENTS — Looply (Academic Phase 1)

> Scope: Listing functional requirements + business rules. Messaging details, transaction cards, history belong to Chat/Conversation; file upload processing belongs to Media. No API/DB structure here.

## 1. Feature List

| ID | Feature | Key requirement |
|---|---|---|
| LISTING-001 | Create Listing | Create SALE, RENT, or EXCHANGE with valid data + at least one image. |
| LISTING-002 | Edit Listing | Owner edits content, price, location, contact, media subject to constraints. |
| LISTING-003 | Delete Listing | Soft delete with confirmation; no self-service restore. |
| LISTING-004 | Manage own Listings | View own ACTIVE/HIDDEN Listings, incl. those hidden after transaction. |
| LISTING-005 | View public list | Show only ACTIVE Listings; guests can browse. |
| LISTING-006 | View Listing detail | Show info, media, price/rental unit, location, owner, valid actions. |
| LISTING-007 | Hide Listing | Owner changes ACTIVE → HIDDEN; pending proposals pause. |
| LISTING-008 | Reopen Listing | Owner changes HIDDEN → ACTIVE; confirm when reopening Listing with accepted transaction. |
| LISTING-009 | Update status by transaction | Accepted SALE/EXCHANGE → HIDDEN; accepted RENT remains ACTIVE. |
| LISTING-010 | Follow Listing | Signed-in user follows another user's Listing. |
| LISTING-011 | Unfollow Listing | Follower unfollows Listing. |
| LISTING-012 | View followed Listings | View followed Listings subject to visibility permissions. |
| LISTING-013 | Search | Search titles case-insensitively, supporting Vietnamese with/without diacritics. |
| LISTING-014 | Search suggestions | Suggest ACTIVE titles, about 5–8 items, ~300 ms debounce. |
| LISTING-015 | Filter Listings | By transaction type, price, province/city, posting time. |
| LISTING-016 | Sort | Newest, oldest, price ascending or descending. |
| LISTING-017 | Nearby feed | ACTIVE Listings in same province/city, newest first; manual location selection allowed. |
| LISTING-018 | National feed | ACTIVE Listings nationwide, randomized, no duplicates in one scroll session. |
| LISTING-019 | Infinite Scroll | ~12 Listings/page; load while scrolling; reset on query/tab/filter/sort change. |

## 2. Data and Creation Rules

- **Required:** title, description, transaction type, location, **1–5 images**. Video optional, max **1**; Media defines size/duration limits + upload flow.
- Title 10–150 + description 20–5000 Unicode code points after trimming ASCII whitespace both ends, within existing DB limits; never count with JS `.length`.
- **SALE:** listed price in VND, **> 0**.
- **RENT:** listed price in VND, **> 0**, unit **day or month**.
- **EXCHANGE:** no monetary price/rental unit/monetary negotiation; describe exchange terms in Listing.
- Location required, suggested from profile but editable + stored independently. Contact phone suggested from profile, independently editable.
- Distinguish creation date (`createdAt`) from update date (`updatedAt`); edits don't change creation date.

## 3. Editing and Deletion

- Only Listing owner can modify; backend verifies ownership.
- **No Conversation yet:** edit normally. **Conversation exists:** show warning + require confirmation; cancellation saves nothing. On confirmation, notify people with related Conversation, **not** users who only follow.
- Once related Conversation exists, **transaction type cannot change**. Other fields may change subject to constraints; at least one image must remain.
- Changing listed price leaves pending proposals **valid**, preserving send-time info/price; new price applies to future proposals.
- Editing doesn't auto-change Listing status or remove follows. Transaction-accepted HIDDEN Listing must be reopened to ACTIVE before editing transaction content.
- Deletion requires confirmation; set `DELETED` (soft delete), hide from normal management, disallow self-service restore. Preserve data + old Conversations.

## 4. Listing Lifecycle — Exactly 3 States

| State | Public | New transactions | Pending proposals | Owner management |
|---|---|---|---|---|
| `ACTIVE` | Yes | Allowed | May be processed | Yes |
| `HIDDEN` | No | No | Preserved, **acceptance paused** | Yes |
| `DELETED` | No | No | Cannot continue acceptance | Hidden from normal list |

- `ACTIVE ↔ HIDDEN`: owner may hide/reopen; reopening after transaction acceptance requires confirmation + **preserves transaction history**. Resume pending proposals when ACTIVE returns.
- `ACTIVE/HIDDEN → DELETED`: soft delete, no self-service restore.
- Never use `COMPLETED`, `UNAVAILABLE`, or `hiddenReason` as Listing states.
- Existing Conversations may continue messaging when Listing HIDDEN/DELETED; never create new Conversations/transactions from those Listings. Summary of deleted Listing may remain in Chat history.

## 5. Transaction Interactions in Conversation

### SALE — Sale
1. **Contact:** ask buyer to confirm purchase at **listed price**, no negotiation. If confirmed, open/create Conversation + send transaction card; seller has **Chấp nhận** action.
2. **Negotiate price:** buyer enters proposed price **> 0 VND**, sends card with Listing details, send-time listed price, proposed price; seller has **Chấp nhận** + **Không chấp nhận** actions.
3. **Accept:** record accepted transaction; Listing → `HIDDEN`; other pending proposals **not cancelled**, only paused until Listing returns ACTIVE.
4. **Reject:** proposal → `REJECTED` without changing Listing status; buyer must **create new proposal** to continue and cannot reuse rejected card.

### RENT — Rental
- Contact/proposal flows match SALE; proposed price **> 0** and uses Listing's day/month rental unit.
- On owner acceptance, record accepted rental transaction but **Listing remains ACTIVE**, not auto-hidden; multiple rental transactions allowed.

### EXCHANGE — Exchange
- User contacts owner; Conversation shows Listing card + owner **Chấp nhận** action.
- On acceptance, Listing → `HIDDEN`; other pending proposals pause as with SALE.
- **No** price entry or monetary negotiation.

### General Rules
- Each transaction request/card preserves info + price at send time; history not overwritten when Listing edited/reopened.
- `REJECTED` proposals cannot be accepted. Preserve `PENDING` proposals while Listing HIDDEN; accept only while ACTIVE.
- Backend controls concurrent updates to prevent duplicate SALE/EXCHANGE acceptances in one ACTIVE cycle.
- Card details, proposal states, history storage, Conversation creation: Chat requirements.

## 6. Following, Search, and Feed

- **Follow:** sign-in required; no self-follow. Editing doesn't remove Follow; never notify solely for Follow. Public discovery excludes HIDDEN/DELETED Listings.
- **Search:** ACTIVE titles only; Vietnamese with/without diacritics, case-insensitive. Empty keyword → normal list; never search description, phone, personal data.
- **Suggestions:** 5–8 relevant ACTIVE titles, ~300 ms debounce; no search history required.
- **Filters:** SALE/RENT/EXCHANGE; min/max price (not for EXCHANGE; RENT uses correct day/month unit); nationwide/same/other province/city; all/24-hour/7-day/30-day range. Filters combinable.
- **Sorting:** newest `createdAt` (default), oldest; price ascending/descending. Never directly compare daily + monthly rental prices; exclude EXCHANGE from price sorting.
- **Nearby feed:** ACTIVE Listings in same province/city, newest first; signed-out users may choose location manually; GPS not required.
- **National feed:** ACTIVE Listings nationwide randomized, no duplicates within one scroll session. Academic Phase 1 doesn't prioritize followed users in Feed ranking.
- **Infinite Scroll:** ~12 Listings/page; prevent duplicates across pages; reset on tab/keyword/filter/sort change; show loading, error, end-of-results states.

## 7. Additional Approved Decisions

- Create Follow only when Listing ACTIVE + both Users may interact with no bidirectional Block; prohibit self-follow + duplicates. HIDDEN retains Follow but hides from normal lists; reopening shows it again; DELETED disallows new follows. Relationship owner may still unfollow when Listing no longer public. Never notify followers.
- Price filters/sorting require exactly one of SALE or RENT; RENT requires DAY or MONTH. Never mix sale/rental prices, daily/monthly rentals, or EXCHANGE into price sorting. API rejects invalid combinations; UI must not offer misleading combinations.
- National feed uses deterministic random order seeded per scroll session, cursor bound to query/filter/sort/seed; never randomize each page independently or store full feed snapshot. Client deduplicates + discards stale responses. No immutable snapshot promised when data changes between pages.
- Chat cards preserve text + image snapshots independent of current Listing, per [Chat requirements](CHAT_REQUIREMENTS.md#6-historical-snapshots-and-image-retention--approved).

Normalization algorithm, lock order, cursor, implementation status: [technical design](../../api/LISTING_MEDIA_DESIGN.md); HTTP schema: [OpenAPI](../../api/openapi.json). Backend Search/Feed/Follow shipped Phase 3; Angular public discovery Phase 5A, Listing/Media management Phase 5B, Listing Follow Phase 5C. Evidence/limits: [Frontend README](../../../frontend/README.md#follow-listing-và-tích-hợp--phase-5c). Chat snapshots + participant notification consumer not implemented; UI only confirms Conversation impact under current contract. Follow/Unfollow don't notify. Never infer overall feature checklist from Backend alone.

## 8. Access and Scope Limits

- **Guests:** view public Listing lists/details, search, filter, sort.
- **Signed-in users:** create Listings, follow, contact owners, create valid transaction requests; cannot transact on own Listing.
- **Owners:** edit, hide, reopen, delete, respond to proposals on their Listings; backend checks permission for every action.
- Academic Phase 1 excludes product categories, condition filters, GPS distance filters, seller ranking, payments, Admin, advanced recommendation algorithms.

---

**Document scope:** 19 features `LISTING-001` through `LISTING-019`. Communication behavior specified at business-contract level; implementation details belong to Chat, Media, Auth/User, Notification.

> **Progress tracking:** See [FUNCTIONAL_REQUIREMENTS.md](../FUNCTIONAL_REQUIREMENTS.md). This file describes business requirements only, not implementation status.
