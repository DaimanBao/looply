# USER — Functional Requirements (Academic Phase 1)

**Scope:** User profiles, avatar, Follow/Unfollow, Block/Unblock, contact information updates. Business behavior only; no code structure/progress.

## Features

| ID | Feature | Key requirement |
| --- | --- | --- |
| USER-001 | View own profile | Signed-in users view own profile + account info. |
| USER-002 | View another profile | Navigate from name/avatar to public Profile; view avatar, display name, bio, province/city, Followers/Following counts, publicly visible Listings. Listings can be opened/viewed/interacted per permission; on Profile only Follow/Unfollow + Block/Unblock allowed; never edit/manage another's profile. |
| USER-003 | Edit profile | Owner edits display name, bio, province/city; email/phone not edited in this form. |
| USER-004 | Update avatar | Owner uploads replacement avatar; Media processes file. |
| USER-005 | Delete avatar | Owner deletes current avatar → default avatar. |
| USER-006 | Follow | Follow another user; no self-follow, duplicate relationships, or new Follow while either side Blocks. |
| USER-007 | Unfollow | Unfollow after confirmation; no data change if not currently following. |
| USER-008 | View Followers | View follower list + count; select account to open Profile. |
| USER-009 | View Following | View following list + count; select account to open Profile. |
| USER-010 | Block | Block another user; no self-block/duplicate Blocks. Delete Follow both directions, prevent two-way interaction; for signed-in users hide each other's Profile/Listings while preserving Chat history. |
| USER-011 | Unblock | Only blocker can unblock; restore Follow/Chat eligibility under normal rules without creating a Follow relationship. |
| USER-012 | Block list | Users view/manage accounts they personally Block; list is private. |
| USER-013 | Add/change email | Separate form; update new email only after Auth verifies Email OTP sent to new address. |
| USER-014 | Change phone | Separate form; update new phone only after Auth verifies SMS OTP sent to new number. |
| USER-015 | Change username | First change immediately, then once every 30 × 24 hours; enforce uniqueness + prevent concurrent updates. |
| USER-016 | Delete/cancel account deletion | Re-authenticate, wait 30 days, allow explicit cancellation before DELETING; idempotent cleanup; preserve Chat history per policy below. |
| USER-017 | Province/city catalog | PostgreSQL API returns active catalog from authoritative dataset; server validates codes. |

## General Rules

- **Access:** Guests may view Profile + public Listings; Follow/Block/data changes require sign-in. Only owner can edit profile, avatar, contact details; Backend must authorize.
- **Profile and Listing:** On another user's Profile show only public Listings; changing profile province/city doesn't update Listing location.
- **Follow:** Follow/Unfollow creates no Notification; counts reflect actual relationships. Block removes Follow both ways; Unblock doesn't restore Follow.
- **Block:** Prevent two-way interactions + hide each other's Profile/Listings for signed-in users; preserve Chat history. Never notify on Follow/Block/Unblock. Interaction services must use same User-pair lock protocol to prevent races.
- **Avatar:** Show default avatar after deletion; upload/validation/processing follow Media requirements.
- **Contact information:** Email optional at registration, may be unverified; normalization/ownership in [Auth](AUTH_REQUIREMENTS.md). Replacing verified email/phone requires action-specific re-auth + OTP to new address; never trust client-declared verification state.
- **Display Name:** required, Unicode (incl. Vietnamese), 1–60 Unicode code points; never use JS `.length` for non-BMP chars; no unapproved whitespace-stripping rules.
- **Username:** unique, lowercase, 3–30 chars `[a-z0-9_]`; `_` alone valid. `usernameChangedAt = NULL` means never changed: changeable immediately after registration, incl. Google accounts with generated usernames. After each successful change wait 30 × 24 hours; service uses conditional update/transaction to prevent concurrent requests. Never use `updatedAt` as cooldown baseline.
- **Province:** PostgreSQL catalog of 34 provinces/cities, idempotently seeded from authoritative source; server checks valid code + active status. Changing User Province doesn't edit Listing.

## Approved Account Deletion Lifecycle

- Exactly four states: `ACTIVE -> PENDING_DELETION -> DELETING -> DELETED`; default `ACTIVE`.
- `ACTIVE` has no `deletionRequestedAt`; `PENDING_DELETION` + `DELETING` require request timestamp. `DELETED` may retain/clear it during anonymization so CHECK doesn't block cleanup.
- Deletion request requires re-auth + 30-day wait. Sign-in doesn't restore account; cancellation requires explicit confirmation, returns to `ACTIVE`, clears request timestamp. Once `DELETING`, cancellation/restore forbidden.
- During wait, hide Profile/Listing through User status without overwriting Listing's original display status; block normal interactions + new messages while preserving history for other participant.
- Deletion/anonymization idempotent + resumable after partial failure, completing required steps before `DELETED`. Preserve User ID; never reuse/transfer history to new account. Release old username/email/phone only after completion.
- Service uses conditional updates + same User lock protocol as Auth to control transitions, waiting period, irreversibility; CHECK protects only state/timestamp combinations. Outbox durably preserves state/lease/retry; write DELETED only after required DB/storage steps succeed.

### Chat Policy on Account Deletion

- Preserve normal Conversations, message content, Chat Media for remaining participant. When User is DELETED, display only "Tài khoản đã xóa"; never expose technical username, avatar, old profile.
- Never auto-scan, redact, or delete messages containing email/phone/address/personal info. Sensitive content/files follow separate report/request process with validity checks; automatic scanning out of Academic Phase 1 scope.
- Worker never deletes Chat Media. Avatar/Listing Media cleanup must distinguish purpose + Message references. Never create Conversations/send new messages to deleted account.
- During 30-day wait, retain original Listing/Media data/status; afterward permanently soft-delete Listings + clean unneeded content/profile/credentials/media. Retain UUID + minimal history references; complete required cleanup before DELETED.

### Backup and Restore

- Looply-managed backups max age 30 days from creation, no auto-renew; encrypt + restrict access. Account Deletion must not depend on editing/deleting individual backups.
- Restore in isolated environment serving no users, running no interaction processes. Reconcile against trustworthy deletion-state source **independent of backup** incl. changes after backup time.
- Restore PENDING_DELETION accurately, continue DELETING idempotently, reapply anonymization/cleanup for DELETED. Verify deleted credentials/profile/data not restored before opening system.
- If deletion-state source missing/incomplete or any check fails, don't open system. Repository has no backup/restore infra, backup encryption, independent deletion ledger, or automatic retention cleanup; these are unimplemented operational requirements, not active features.

## Module Boundaries

- **User:** Profile, avatar reference, Follow/Block relationships, email/phone change flow.
- **Auth:** Issue/verify OTP, protect contact updates, authenticate users.
- **Media:** Validate, process, store avatar images.
- **Listing:** Determines public Listings + interaction permissions.
- **Chat:** Enforces messaging restrictions when Block exists, preserves Conversation history.
- **Notification:** Never notifies solely for Follow/Unfollow.

## Unspecified Out-of-Scope Items

Never add features outside this list without a new requirement.

> **Progress tracking:** See [FUNCTIONAL_REQUIREMENTS.md](../FUNCTIONAL_REQUIREMENTS.md). This file describes business requirements only, not implementation status.
