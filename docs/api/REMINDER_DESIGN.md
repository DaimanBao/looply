# Reminder — Design and Integration

Business source: [REMINDER_REQUIREMENTS.md](../requirements/modules/REMINDER_REQUIREMENTS.md). HTTP contract: [openapi.json](openapi.json).

## Responsibilities

Reminder reads profile through `UserService.me`, uses Auth session middleware, returns only codes `PHONE`, `EMAIL`, `PROVINCE`. Phone/email need value + verification timestamp; province must be set. Never remind about avatars, update User, or create Notification/outbox/job.

## API and Session Lifecycle

- `GET /api/reminders`: recomputes missing items without consuming presentation opportunity.
- `POST /api/reminders/presentation`, body `{}`: recomputes profile, grants one presentation for current `AuthSession.id`, returns `{items:[...]}`. Later calls return `{items:[]}`.
- Both require Bearer ACTIVE + `Cache-Control: no-store`; never accept userId/sessionId from client.
- Redis `SET NX EX` grants opportunity atomically across requests/tabs/processes. Key uses dedicated namespace + Auth-provided session UUID; TTL seven days matching current session max absolute lifetime. Never store contact information, JWT, refresh token. No table/migration/dependency added.
- Refresh tokens keep same AuthSession → no extra opportunity. Login creates new AuthSession; logout/revoke makes old token unusable. Backend restart doesn't clear Redis keys.
- Opportunity consumed when server returns response, not when browser confirms card rendered. If response lost after consumption, never replay in that session (preserve at-most-once limit). Redis failure → 503, doesn't break login or block other features. Redis data loss may repeat reminder; this is not permanent profile data.

## Angular

Use one small card in shell, not modal. Store calls presentation once upon receiving ACTIVE session; no repeat on navigation/token rotation. Keep card until closed, "Để sau" selected, or update selected; never reopen in current session, incl. page reload. Guests/PENDING_DELETION accounts don't see card. Errors provide retry button; loading doesn't block router.

Items navigate to `/account/contacts?kind=phone`, `/account/contacts?kind=email`, `/account/edit#province`. Contact forms continue using existing re-auth + OTP flows. When ProfileStore receives new profile, GET recomputes missing items for open card without granting another opportunity. Every response bound to identity generation, request revision, ACTIVE status; closing card/switching accounts invalidates pending responses.

## Tests

Unit tests check combinations of three conditions + confirm no avatar reminder. Integration uses PostgreSQL `looply_test` + test Redis through guarded fixture, checking permissions, concurrent opportunity grants, refresh/logout/new sessions, updated profiles, absence of Notification creation. Angular tests cover visibility, navigation, card dismissal, retry, stale responses after session changes.
