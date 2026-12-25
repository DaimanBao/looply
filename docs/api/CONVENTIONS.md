# Backend API Conventions

## Contract Status

- Each [OpenAPI](openapi.json) operation declares `x-implementation-status: implemented|planned`. Core/Auth/User, nine Listing CRUD/management/image operations in phase 2, six Discovery/Follow/public User Listings operations in phase 3 implemented. Planned operation summary starts `[PLANNED]`; design contract without route, not active endpoint. On implementation, update classification, mount route, add tests together. Contract regression checks compare implemented routes exactly; local refs, `operationId`, schemas checked for both groups. Planned status doesn't exempt implemented routes from verification.
- Lifecycle/search/cursor/rollout design: [LISTING_MEDIA_DESIGN.md](LISTING_MEDIA_DESIGN.md); snapshots: [database design](../database/CHAT_SNAPSHOT_DESIGN.md). Never mark Listing/Chat complete.

## Listing/Media Transport

- Public reads accept optional Bearer; invalid tokens → 401. Public predicates enforce owner lifecycle + bidirectional Block. Mutations require ACTIVE; owners can read own HIDDEN listings; DELETED listings have no normal detail/media.
- Optimistic concurrency uses only `expectedVersion` in PATCH/DELETE bodies based on Listing.version; missing/invalid → 400; stale → 409 `LISTING_VERSION_CONFLICT`. No ETag/If-Match/412/428 for this API. Follow/cancel TEMP doesn't change Listing version.
- Price Decimal(15,0) and sizeBytes BigInt serialize as decimal strings. Image input ≤10 MiB; video ≤100 MiB/180s. Server verifies MIME/duration. Upload one raw `application/octet-stream` file; no base64/multipart/public storage key/presigned URL.
- Listing lists return `{data,pagination:{nextCursor}}`, opaque `after` keyset, default limit12/max48; independent of User UUID pagination. Suggestions max 8, no pagination. Responses/media no-store + X-Request-ID; binary errors remain JSON ErrorResponse.
- Video delivery designed for one bytes Range (206/416); image variants thumbnail/detail WebP. Never serve files via static mount bypassing authorization. Before phase 6 support video returns 503 `MEDIA_VIDEO_UNAVAILABLE`; don't claim acceptance.
- All errors use existing `components.responses.Error`/ErrorResponse; domain codes documented per operation. Video currently returns 503 MEDIA_VIDEO_UNAVAILABLE; IMAGE Range returns 416.

## General Conventions

- HTTP contract source [`openapi.json`](openapi.json), OpenAPI 3.1, implemented/planned per operation. Preserve `GET /api/health` response `{ "status": "ok", "service": "looply-backend" }`; liveness check, no per-request DB promise.
- Every app response includes `X-Request-ID`. Reuse only UUID-form request IDs; replace others with new UUID. Never trust `X-Forwarded-For` without approved reverse-proxy config.
- Errors `{ "error": { "code": "...", "message": "...", "requestId": "...", "details": [{ "path": "body.field", "code": "..." }] } }`. `details` only for validation errors, no input values. Groups: 400 validation/invalid JSON; 401 authentication; 403 authorization/CORS; 404 not found; 409 conflict; 413 oversized body; 415 unsupported content encoding; 429 rate limit; 500 internal; 503 database unavailable. Never return stack traces, queries, constraint names, DB error content to clients in any environment.
- Successful responses use explicit DTOs; don't wrap health or return DB models. Serialize monetary decimals as finite strings. Followers/Following/Blocked accept limit `1-100` (default 30), `after` UUID, return `{data,pagination:{nextCursor}}`; sort UUID ascending, fetch one extra row for cursor. Never serialize profile/email/phone/credential data in one public DTO.
- Validate body/query/params with Zod. `validatedHandler` passes transformed output to typed controllers; preserves Express 5 `req.query` getter behavior. Cross-group input error ordering validates each group in order via shared error shape. Middleware needing separate step before binary parser still uses `validateRequest`. Canonicalize resource-lock UUIDs to lowercase. Features own DTO/controller/routes, mount via `featureRouters`. Routes connect only declared middleware/handlers from owning files.
- CORS allows only HTTP(S) origins in `CORS_ORIGINS`; default no cross-site origin. Credentials default off. Valid preflight returns 204 without consuming API quota. Rate limits apply to `/api`, incl. health, by direct connection IP; in-memory store per process, resets on restart. Environment settings, not account-suspension policy.
- Routes used in tests to trigger validation/errors exist only in injected test Routers; not production APIs, never add to OpenAPI.

## Auth/User Transport

- Bearer Access Token contains User/session identity only; JWT lifetime 15 minutes. Server checks AuthSession + User state each request; revocation applies before Access Token expiry.
- Refresh Token opaque secret sent only in HttpOnly Cookie `looply_refresh`, SameSite=Strict, Path=/api/auth, Secure production. Refresh/logout require allowlisted Origin; CORS credentials enabled for exact origin. No wildcard, no refresh token in JSON.
- Login/register/refresh return `{accessToken,expiresIn,status}`. Google challenge returns nonce/challengeId; Angular uses nonce when requesting credentials. OTP returns challengeId/expiresIn only, not code; re-auth returns proof/expiresIn only, not password/OTP.
- Protected requests use Bearer. `/auth/otp/request`, `/auth/google/challenge`, public profiles accept optional Bearer where specified. Protected OTP purposes require ACTIVE session. Invalid/expired optional tokens rejected, never downgraded to anonymous to bypass Block.
- Auth/User responses Cache-Control no-store. Email/phone only in `/users/me` DTO; public profiles contain no verification timestamps, hashes, tokens.
- Browser supplies Origin header; Angular must not set this forbidden header. Angular keeps JWT in memory, uses withCredentials, combines concurrent refreshes into one request. See [Backend README](../../backend/README.md#tích-hợp-angular).
- Avatar upload raw `application/octet-stream`, not multipart/base64/storage paths. Server validates content, decodes, optimizes before pointer replacement. Avatar GET follows Profile/Block permissions, exposes no storage URL.
- PENDING_DELETION accounts may only GET `/users/me` and DELETE `/users/me/deletion`; sign-in doesn't cancel deletion. DELETING/DELETED cannot create/use sessions. Backend gate for future Chat/Listing interactions rejects either direction; do not add fake Chat/Listing endpoints.
