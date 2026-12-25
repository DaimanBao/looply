# AUTH — Functional Requirements (Academic Phase 1)

**Scope:** Registration, sign-in, identity verification, session management, request authentication. Behavioral requirements only; code structure/implementation progress not covered.

## Features

| ID | Feature | Key requirement |
| --- | --- | --- |
| AUTH-001 | Local registration | Accept username, password, phone, province/city, valid SMS OTP; create account only after successful verification. Email optional; need not be verified at registration. |
| AUTH-002 | Registration OTP | Send SMS OTP to registering phone; Backend verifies before account creation + records phone as verified. |
| AUTH-003 | Username/password sign-in | Verify username + password hash; use username, not email. |
| AUTH-004 | Phone/OTP sign-in | Send/verify SMS OTP for phone belonging to valid account; apply attempt limits. |
| AUTH-005 | Google sign-in | Backend verifies Google credential; create new Google account when appropriate. Never auto-link/merge with local account, even when email matches. |
| AUTH-006 | Create session | After successful registration/sign-in, issue Access Token + Refresh Token; store session server-side; multiple devices supported. |
| AUTH-007 | Refresh session | Accept only valid, unrevoked Refresh Token; rotate on every refresh; never reuse old token. |
| AUTH-008 | Sign out | Revoke current session + Refresh Token; reject that session's Access Token during request auth. |
| AUTH-009 | Verify phone change | Send/verify SMS OTP to **new phone**; update only after successful verification. |
| AUTH-010 | Verify add/change email | Send/verify email OTP to **new email**; replace verified email only after successful verification. Unverified email declaration grants no ownership. |
| AUTH-011 | Authenticate request | Backend validates Access Token + provides authenticated identity; resource-owning module checks business authorization. |
| AUTH-012 | Change password | Require action-specific re-auth; validate new password; revoke other sessions after change. |
| AUTH-013 | Recover password | Send OTP only to verified email/phone of account; don't reveal account existence; revoke all sessions on success. |
| AUTH-014 | Link Google | Link provider sub to signed-in account after additional auth; never auto-merge by email. |
| AUTH-015 | Re-authentication | Verify password, owned phone OTP, or linked Google account; issue one-time proof bound to action/session, valid 5 minutes. |
| AUTH-016 | Manage sessions | List own session metadata + revoke individual sessions; never return hashes/tokens or allow editing another User's session. |

## General Rules

- **Username:** normalize lowercase; 3–30 chars matching `^[a-z0-9_]{3,30}$`, incl. `_` alone; unique, independent of email. Username changes: [User](USER_REQUIREMENTS.md).
- **Email:** optional, may be unverified; normalize with `trim().toLowerCase()` before storage/comparison, preserving dots + `+suffix`. Multiple Users may declare same unverified email; only one User may own a verified email. On ownership establishment, service atomically invalidates conflicting unverified declarations incl. concurrent requests. Partial unique index protects verified ownership but doesn't clean declarations. Never use email as Google identity.
- **Password:** 8–128 Unicode code points; special chars allowed; hash Argon2id + random salt; reject common/compromised via breach checking. Store only hash, never log plaintext; if password-check provider fails, don't accept password change/creation.
- **Phone:** required + unique for local registration; normalize E.164; verify before account creation.
- **SMS OTP:** 6 digits, expires 5 minutes, ≤5 attempts; resend after ≥60 seconds, ≤5 sends/hour; lock 15 minutes when exceeded. Redis stores HMAC OTP, attempts, cooldown, destination-wide limits; resend doesn't reset failed attempts. Challenge bound to purpose, destination, User/session for protected actions; consume code atomically once. Keep old `OtpChallenge` table but never use for new OTPs.
- **Re-authentication:** store proof hash in Redis, bound to action + current session, valid 5 minutes, one-time. Redis failure rejects action; no memory/PostgreSQL fallback.
- **Sign-in/recovery OTP:** bind to User who owned verified contact when issued; if contact moves to another account, issued code can't sign in or reset new owner's password. Backend selects User ID + checks ownership in transaction; never accept User ID from client.
- **OTP security:** Backend checks expiry, attempt count, cooldown, OTP purpose; never store/log plaintext OTP or accept client-declared verification state.
- **Tokens:** JWT Access Token lasts 15 minutes; Angular keeps in memory; Refresh Token random, hashed by AuthSession, rotated atomically, absolute expiry 7 days. Refresh uses HttpOnly Cookie; every Access Token request checks server session not revoked/expired. Cookie-only refresh/logout requires allowlisted Origin; never return refresh token in JSON.
- **OTP providers:** SMS/email use separate adapters; fakes development/test only, never expose OTP via public Auth/User APIs, normal responses, logs; production must reject fakes. Separate decision 13/11/2026 permits Development CLI via independent loopback listener, disabled by default, separate auth key, rejected Production; reads only live delivery bound to correct challenge, doesn't change Redis TTL/cooldown/attempts or bypass verification. Instructions/safeguards: [OTP inspector](../../../backend/src/development/README.md). Configure + verify actual sending via real gateway before operation; never assume commercial provider integrated.
- **Google:** identify by provider `sub`; generate unique username; password not required; account may have no phone or province/city. If Google verified email matches Looply verified email, linking requires one-time additional auth; never auto-merge.

## Module Boundaries

- **Auth** owns credentials, OTP, email/phone verification, tokens, sessions, identity authentication.
- **User** owns profiles/update flows; adding/changing email/phone must use Auth verification. User can't directly edit fields before verification.
- Profile completion reminders belong to Reminder with User–Frontend coordination; Auth only verifies contact information.

## Scope Boundaries

No providers/sign-in methods beyond three approved. Account lifecycle/deletion cancellation: [User](USER_REQUIREMENTS.md). PENDING_DELETION account may sign in to view own info + cancel deletion; sign-in doesn't restore it or permit normal interactions. DELETING/DELETED cannot create sessions.

> **Progress tracking:** See [FUNCTIONAL_REQUIREMENTS.md](../FUNCTIONAL_REQUIREMENTS.md). This file describes business requirements only, not implementation status.
