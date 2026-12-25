# FUNCTIONAL REQUIREMENTS — Looply Progress Checklist (Academic Phase 1)

**Purpose:** Single source tracking progress across **all Academic Phase 1 features**. Read first to identify features; open module file only for business details. **Not limited to MVP.**

## Update Rules

- `[ ]` = **not confirmed complete** (unstarted, in progress, or insufficiently tested); `[x]` = **implemented, tests passed, review passed**.
- **Never infer progress from requirements docs.** Compare source, contract, tests, review; record what exists/missing in status column. API or fake-provider demo ≠ full feature complete.
- Change `[ ]` → `[x]` only after feature meets module requirements, relevant tests pass, no blocking defect. On regression, revert to `[ ]`.
- After each completed phase, update correct checklist cells + record brief evidence in work report/PR (tests run/results). Never copy progress into module files.
- Feature codes are stable identifiers; if requirements change, update owning module first, then inventory/checklist. Never add/remove business behavior independently.
- Workflow: [DEVELOPMENT_WORKFLOW.md](../workflows/DEVELOPMENT_WORKFLOW.md); detailed requirements: [modules/](modules/).

## Overview

| Group | Total | Confirmed complete |
|---|---:|---:|
| AUTH | 16 | 7 |
| USER | 17 | 13 |
| LISTING | 19 | 15 |
| MEDIA | 10 | 1 |
| CHAT | 17 | 17 |
| NOTIFICATION | 10 | 10 |
| REMINDER | 7 | 7 |
| **Total** | **96** | **70** |

> Update overview counts together with checklist cells; never mark items complete without evidence.

**Review dated 13/11/2026:** source `8477d6c` (after PR #25). Backend/Frontend didn't differ from `36596d0` (passing CI). `[ ]` doesn't mean no code exists: local OTP flows demoed with fake SMS/email but real sending not accepted; features missing UI/module integration remain unchecked. `[x]` reflects verified feature scope, not production readiness of whole system.

Phase 5C update: codes LISTING-010/011/012 verified/reviewed; Listing/Media descriptions updated for merged Phase 5B; never mark codes outside Phase 5C verification complete.

## AUTH — 16 Features

Details: [`AUTH_REQUIREMENTS.md`](modules/AUTH_REQUIREMENTS.md)

| Done | ID | Feature | Actual status / remaining work |
|---|---|---|---|
| [ ] | `AUTH-001` | Local registration | Registration API/UI + E2E exist; SMS fake, real sending not accepted. |
| [ ] | `AUTH-002` | Registration OTP | Redis/TTL/attempts/cooldown verified; no real SMS yet. |
| [x] | `AUTH-003` | Username/password sign-in | API/UI, hash verification, sign-in tests exist. |
| [ ] | `AUTH-004` | Phone/OTP sign-in | API/UI + phone OTP tests with fake SMS; no real sending. |
| [ ] | `AUTH-005` | Google sign-in | Backend + verifier test; real Google UI/client not accepted. |
| [x] | `AUTH-006` | Create session | Server session, Access Token/HttpOnly refresh cookie, multi-session tests exist. |
| [x] | `AUTH-007` | Refresh session | Atomic rotation, single-flight, race/revocation tests exist. |
| [x] | `AUTH-008` | Sign out | UI/API revoke session + cookie; sign-out tests exist. |
| [ ] | `AUTH-009` | Verify phone change | API/UI, re-auth, new-phone OTP; real SMS not accepted. |
| [ ] | `AUTH-010` | Verify add/change email | API/UI, atomic ownership, new-email OTP; real email not accepted. |
| [x] | `AUTH-011` | Authenticate request | JWT/server session, guard/interceptor, access-revocation tests verified. |
| [x] | `AUTH-012` | Change password | UI/API, breach check, one-time proof, other-session revocation, passing tests exist. |
| [ ] | `AUTH-013` | Recover password | UI/API, account-enumeration protection, all-session revocation; OTP still fake provider. |
| [ ] | `AUTH-014` | Link Google | Backend/proof + anti-auto-merge test; no UI/real Google integration. |
| [ ] | `AUTH-015` | Re-authenticate sensitive action | Password/phone OTP in UI; Google Backend/test only, real OTP not accepted. |
| [x] | `AUTH-016` | Manage sessions | Own-session list/revocation + tests against accessing another user's session. |

## USER — 17 Features

Details: [`USER_REQUIREMENTS.md`](modules/USER_REQUIREMENTS.md)

| Done | ID | Feature | Actual status / remaining work |
|---|---|---|---|
| [x] | `USER-001` | View own profile | Owner API/UI, private-data separation, identity-scoped cache tests exist. |
| [ ] | `USER-002` | View another profile | Public profile + UI relationships exist; Profile Listing list missing. |
| [x] | `USER-003` | Edit profile | Name, bio, province form/API + authorization/validation tests exist. |
| [x] | `USER-004` | Update avatar | UI/API, real image decoding, local storage, safe avatar replacement tests. |
| [x] | `USER-005` | Delete avatar | UI/API deletion, default fallback, post-commit cleanup. |
| [x] | `USER-006` | Follow | UI/API; idempotency, no self-follow, Block race tests. |
| [x] | `USER-007` | Unfollow | UI confirmation, idempotent API, relationship tests. |
| [x] | `USER-008` | View Followers | Profile count, paginated list, profile links. |
| [x] | `USER-009` | View Following | Profile count, paginated list, profile links. |
| [x] | `USER-010` | Block | UI/API + Profile/Listing hiding; Chat verified Block/Unblock via real User API, blocking sends both ways while preserving history. |
| [x] | `USER-011` | Unblock | UI/API confirmation removing own Block; test confirms Follow not auto-restored. |
| [x] | `USER-012` | Block list | Private paginated list + confirmed unblock action. |
| [ ] | `USER-013` | Add/change email | Form/API + re-auth/OTP; real email provider not accepted. |
| [ ] | `USER-014` | Change phone | Form/API + re-auth/OTP; real SMS provider not accepted. |
| [x] | `USER-015` | Change username | UI/API, first-change/30-day timing, concurrent-update tests. |
| [ ] | `USER-016` | Account deletion lifecycle | UI request/cancel + cleanup worker tested; independent backup/restore/retention not implemented. |
| [x] | `USER-017` | Province/city catalog | PostgreSQL catalog of 34 provinces, API, idempotent seed, province selector UI. |

## LISTING — 19 Features

Details: [`LISTING_REQUIREMENTS.md`](modules/LISTING_REQUIREMENTS.md)

Backend implements CRUD/management, Search/Suggestions/Filters/Sorting/keyset pagination, two Home Feeds, Follow/Unfollow/Followed Listings, image/video upload/delivery. Angular public discovery Phase 5A passed [Final Review PR #24](https://github.com/DaimanBao/looply-rebuild/pull/24), incl. reload-detail/video regression fix after token rotation; no separate review remains. Angular Listing/Media management Phase 5B merged via PR #26. Follow/Unfollow/followed list + Discovery/Detail/Auth/My Listings integration verified Phase 5C per [Frontend README](../../frontend/README.md#follow-listing-và-tích-hợp--phase-5c). Chat integrated Listing Detail, accept, reopen/activeCycle; Notification Outbox processes Listing edit notifications for eligible participants. Backend evidence: [Integration tests](../archive/INTEGRATION_TESTS.md).

| Done | ID | Feature | Actual status / remaining work |
|---|---|---|---|
| [ ] | `LISTING-001` | Create Listing | SALE/RENT/EXCHANGE API/UI + atomic media exist Phase 5B; see Frontend README for evidence/limits. |
| [ ] | `LISTING-002` | Edit Listing | Editor/version/confirmation exist. Notification consumer handles Listing edit events per recipient rules in Notification module. |
| [ ] | `LISTING-003` | Delete Listing | Confirmation/soft-delete UI, expectedVersion, Chrome E2E exist Phase 5B; not fully rechecked Phase 5C. |
| [ ] | `LISTING-004` | Manage own Listings | My Listings/filter/cursor exist Phase 5B; Phase 5C added navigation to followed list. |
| [x] | `LISTING-005` | View public list | Public API/UI, visibility/Block/lifecycle filtering, guest tests. |
| [x] | `LISTING-006` | View Listing detail | API/UI/gallery/owner/Follow/Chat action; targeted Detail/Profile + Chrome guest/sign-in/open Chat PASS. |
| [x] | `LISTING-007` | Hide Listing | UI/version/ownership/Phase 5B hide E2E; atomic SALE/EXCHANGE accept hides + RENT stays ACTIVE verified. |
| [x] | `LISTING-008` | Reopen Listing | Phase 5B UI confirmation/version/cycle; Chat integration verified pending continuation + new acceptedCycle after reopen. |
| [x] | `LISTING-009` | Update status by transaction | SALE/RENT/EXCHANGE accept, concurrent accepts, rollback, history preservation verified via PostgreSQL/Chrome. |
| [x] | `LISTING-010` | Follow Listing | Discovery/Detail API/UI, self/guest/repeated-click prevention, stale-response handling, Phase 5C Chrome E2E pass. |
| [x] | `LISTING-011` | Unfollow Listing | Idempotent Unfollow API/UI, shared state, Phase 5C Chrome E2E pass; no notification emitted. |
| [x] | `LISTING-012` | View followed Listings | Dedicated ACTIVE list, cursor/dedup/retry/identity reset, Phase 5C tests pass. |
| [x] | `LISTING-013` | Search | API/UI search Vietnamese titles with/without diacritics; query/cancellation tests. |
| [x] | `LISTING-014` | Search suggestions | API/UI suggestions, 300 ms debounce, stale-response tests. |
| [x] | `LISTING-015` | Filter Listings | API/UI filters by type, province, price/unit, time; valid/invalid combinations tested. |
| [x] | `LISTING-016` | Sort | API/UI time/price sorting + constraints preventing mixed types/rental units. |
| [x] | `LISTING-017` | Nearby feed | API/UI Nearby with explicit province selection; permissions + filter changes tested. |
| [x] | `LISTING-018` | National feed | API/UI National random seed/cursor; ordering + deduplication tested. |
| [x] | `LISTING-019` | Infinite Scroll | 12 items/page, observer/load more, reset/dedup/retry, Chrome E2E 12→14 items. |

## MEDIA — 10 Features

Details: [`MEDIA_REQUIREMENTS.md`](modules/MEDIA_REQUIREMENTS.md)

| Done | ID | Feature | Actual status / remaining work |
|---|---|---|---|
| [ ] | `MEDIA-001` | Upload images | Raw upload UI/preview/image validation + Chrome E2E Phase 5B. |
| [ ] | `MEDIA-002` | Upload video | Video upload UI + MP4 Chrome E2E Phase 5B; WebM browser/video 100 MiB not accepted. |
| [ ] | `MEDIA-003` | Delete Media | Editor media removal exists; detach atomic after save, cancellation preserves ATTACHED (Phase 5B). |
| [ ] | `MEDIA-004` | Replace Media | Draft/atomic manifest replacement exists; old media preserved if save fails (Phase 5B). |
| [ ] | `MEDIA-005` | Preview Media | Blob URL preview before save, file removal, editor-leave warning (Phase 5B). |
| [x] | `MEDIA-006` | View Media | Feed thumbnails, detail images, gallery, non-autoplay video controls; tests/UI E2E pass within scope below. |
| [ ] | `MEDIA-007` | Select cover image | UI cover selection independent of order + fallback after removal; targeted Phase 5B tests. |
| [ ] | `MEDIA-008` | Reorder images | Image reorder UI, atomic manifest, targeted Phase 5B tests. |
| [ ] | `MEDIA-009` | Validate Media | Preliminary frontend MIME/bytes/duration checks + actual server content validation; see Phase 5B acceptance limits. |
| [ ] | `MEDIA-010` | Handle Media errors | Uploading/processing/error/retry/cancel states + TTL cleanup; no byte percentage (Phase 5B). |

## CHAT — 17 Features

Details: [`CHAT_REQUIREMENTS.md`](modules/CHAT_REQUIREMENTS.md)

| Done | ID | Feature |
|---|---|---|
| [x] | `CHAT-001` | Create Listing Conversation |
| [x] | `CHAT-002` | Create direct Conversation |
| [x] | `CHAT-003` | List Conversations |
| [x] | `CHAT-004` | View Conversation |
| [x] | `CHAT-005` | Delete Conversation |
| [x] | `CHAT-006` | Send message |
| [x] | `CHAT-007` | Receive message |
| [x] | `CHAT-008` | Message status |
| [x] | `CHAT-009` | Message history |
| [x] | `CHAT-010` | Contact at listed price |
| [x] | `CHAT-011` | Propose new price |
| [x] | `CHAT-012` | Accept transaction |
| [x] | `CHAT-013` | Reject proposal |
| [x] | `CHAT-014` | Proposal history |
| [x] | `CHAT-015` | Inbox grouping |
| [x] | `CHAT-016` | Listing information card |
| [x] | `CHAT-017` | Message notification |

Chat review 20/11/2026: REST/Socket.IO, Angular Inbox/Conversation, images, proposal/snapshot passed targeted tests + Chrome with two accounts. [Chat evidence](../archive/INTEGRATION_TESTS.md#chat-module--20112026), [contract](../api/CHAT_DESIGN.md). `CHAT-017` completed in Notification task with grouping, presence, badge/toast, personal list; [Notification evidence](../archive/INTEGRATION_TESTS.md#notification-module--20112026). Not acceptance of live S3, multiple Backend processes, or p95 NFRs.

## NOTIFICATION — 10 Features

Details: [`NOTIFICATION_REQUIREMENTS.md`](modules/NOTIFICATION_REQUIREMENTS.md)

| Done | ID | Feature |
|---|---|---|
| [x] | `NOTI-001` | New message notification |
| [x] | `NOTI-002` | Listing edit notification |
| [x] | `NOTI-003` | Transaction notification |
| [x] | `NOTI-004` | Notification list |
| [x] | `NOTI-005` | Unread count |
| [x] | `NOTI-006` | Toast notification |
| [x] | `NOTI-007` | Navigation |
| [x] | `NOTI-008` | Mark as read |
| [x] | `NOTI-009` | Mark all as read |
| [x] | `NOTI-010` | Delete notification |

Review 20/11/2026 on `feat/notification-module`: 14 Notification integration, 5 realtime, 22 Angular Notification/Chat/App tests + 6 Chrome groups PASS; [results/review](../archive/INTEGRATION_TESTS.md#notification-module--20112026). One Backend process; no preview/Web Push/email/SMS. Notification + Chat UI merged via PR #29; CI PASS commit `6753e08`. Reminder reviewed separately below.

## REMINDER — 7 Features

Details: [`REMINDER_REQUIREMENTS.md`](modules/REMINDER_REQUIREMENTS.md)

| Done | ID | Feature |
|---|---|---|
| [x] | `REM-001` | Check profile |
| [x] | `REM-002` | Phone reminder |
| [x] | `REM-003` | Email reminder |
| [x] | `REM-004` | Location reminder |
| [x] | `REM-005` | Display reminder |
| [x] | `REM-006` | Dismiss |
| [x] | `REM-007` | Navigate to completion |

Review 20/11/2026 on `feat/reminder-module`: policy, HTTP/PostgreSQL/Redis, Angular, six Chrome groups PASS; [design/lifecycle](../api/REMINDER_DESIGN.md), [Backend evidence](../archive/INTEGRATION_TESTS.md#reminder-module--20112026), [Frontend](../../frontend/README.md#reminder-module). No migration, Notification, or new job.

## Scope Boundaries

- Guests view public Listing/Profile; interactions require sign-in. Academic Phase 1 has no payments, full Admin, or Java backend.
- **Transaction proposals/cards** currently belong to Chat (`CHAT-010` through `CHAT-014`); never create separate Transaction module checklist.
- **Listing** has 3 states: `ACTIVE`, `HIDDEN`, `DELETED`.
- **Reminder** covers only verified phone/email + province/city; no avatar reminder per current module requirements.
- Tracks **business features** only; doesn't replace infrastructure/API/CI/overall test checklists.

## Evidence and Incomplete Areas

| Scope | Available evidence | Remaining limitations |
|---|---|---|
| Auth/User | [Frontend README](../../frontend/README.md#bằng-chứng-local-13112026): Chrome E2E 26 steps, unit/component, typecheck/build, review; [Backend integration](../archive/INTEGRATION_TESTS.md) covers PostgreSQL/Redis, sessions, ownership, concurrency, account deletion. Chat checks session + bidirectional Block when creating new content. | Real SMS/email + real Google UI/client not accepted; Profile has no Listing list. Backup/restore, retention, independent deletion-state source not implemented. |
| Listing/Media Backend | [Integration tests](../archive/INTEGRATION_TESTS.md): CRUD, atomic manifest, image/video upload/delivery, Search/Feed/Follow, visibility/Block permissions, rollback/races, cleanup; atomic Chat accept with Listing/activeCycle; Notification consumer edit handling verified. API follows [OpenAPI](../api/openapi.json). | Live S3 not accepted. |
| Listing/Media Frontend | [Phase 5A](../../frontend/README.md#listing-public-discovery--phase-5a), [Phase 5B](../../frontend/README.md#listing-management-và-media--phase-5b) include discovery/management/media editor; [Phase 5C](../../frontend/README.md#follow-listing-và-tích-hợp--phase-5c) verified Follow/Unfollow/list, account switching, owner permissions via targeted tests + real Chrome/API. Participant Notification connected to Conversation. | Browser E2E verified MP4, WebM/Safari/Firefox/large video not accepted; video downloads full file before playback. |
| Initial review CI | Commit `36596d0`: [Backend CI PASS](https://github.com/DaimanBao/looply-rebuild/actions/runs/43420523096) + [Frontend CI PASS](https://github.com/DaimanBao/looply-rebuild/actions/runs/43420523089); merged via PR #25 into `8477d6c` with no app code change from tested commit. | Historical evidence; Phase 5B/5C CI tied to each final PR commit. Browser E2E for this review is local evidence. Current smoke config in [CI](../workflows/CI.md). |
| Chat | [Backend integration](../archive/INTEGRATION_TESTS.md#chat-module--20112026), [Frontend](../../frontend/README.md#chat-module): Conversation, Message, realtime, images, proposal/snapshot, Inbox, Notification implemented/verified/reviewed. | Live S3, non-Chrome browsers, p95 not accepted. |
| Notification | [Backend](../archive/INTEGRATION_TESTS.md#notification-module--20112026), [Frontend](../../frontend/README.md#notification-module): runtime/consumer/API/UI, read/delete, badge/toast, grouping/presence, recipient, retry/rollback, state synchronization. | One Backend process; p95 not measured; non-Chrome browsers not run. CI has not run. |
| Reminder | AuthSession-bound evaluation/opportunity API, atomic Redis, Angular card, OTP/location navigation verified/reviewed. | Redis data loss may repeat reminder; lost response after grant not replayed. CI for this task has not run. |
