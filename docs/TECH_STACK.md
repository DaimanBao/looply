# Looply — Tech Stack (Academic Phase 1)

> Technology source for AI Agents: technologies, roles, constraints; **no installation instructions**. "Selected" does not mean implemented or successfully tested.

## Architecture and Platform

- **Architecture:** Modular Monolith; one product, Express.js Backend and Angular Frontend separated.
- **Runtime / package manager:** Node.js 24, npm; save and respect `package-lock.json`.
- **Language:** TypeScript for Backend and Frontend.
- **Database:** PostgreSQL **17**, development via Docker; Prisma **7.10.1**. Separate `looply_dev`, `looply_test`, `looply_prod`; production uses durable PostgreSQL Docker volume. Environment details: [`database/README.md`](database/README.md).
- **Deployment:** Docker / Docker Compose; GitHub Actions for CI.

## Backend

| Function | Technology |
|---|---|
| HTTP / REST API | Express.js 5 |
| ORM / PostgreSQL | Prisma 7.10.1, `@prisma/client`, `@prisma/adapter-pg`, `pg` |
| Auth / Security | `argon2`, `jose`, `google-auth-library`, `express-rate-limit`, `helmet`, `cors` |
| Validation | `zod` |
| Upload / image processing | Raw bytes `application/octet-stream`, private staging, `sharp` |
| Video validation | FFprobe/FFmpeg CLI branch 8.1, same release/source commit for Windows/Linux x64. Pin build version + SHA-256 in `scripts/setup-video-tools.mjs`. No npm wrapper/transcoding. Setup/ops in Backend README. |
| Realtime chat / notification | `socket.io` |
| Logging / config | `pino`, `pino-http`, `dotenv` |
| API contract / docs | OpenAPI 3.1, spec at `docs/api/openapi.json` |
| Object storage client | `@aws-sdk/client-s3` on Backend; never issue storage URLs to client |
| Background jobs | PostgreSQL outbox + Node.js worker |
| Temp state / rate limits | Redis 7.4, client `redis` 6.3.1. Used for OTP, re-auth, nonce, Auth rate limit, Chat presence, Reminder per-session presentations |
| Tests | Vitest, `@vitest/coverage-v8`, Supertest |
| Development / code quality | `tsx`, TypeScript compiler, Prettier |

## Frontend

Chat/Notification MVP locks `socket.io` and `socket.io-client` at **4.8.1**, shared server/namespace `/chat` on one Backend process; no Redis adapter/distributed fanout. Notification uses PostgreSQL outbox + in-process presence heartbeat; [contract](api/NOTIFICATION_DESIGN.md).

| Function | Technology |
|---|---|
| Framework | Angular 21, TypeScript |
| Routing / API | Angular Router, HttpClient |
| State / forms | Angular Signals, Reactive Forms, RxJS |
| UI / styles | Angular Standalone Components, SCSS |
| Realtime | `socket.io-client` |
| API types | TypeScript DTO/decoder per OpenAPI |
| Unit / component tests | Angular TestBed + Angular 21-compatible test runner (prefer CLI config) |
| E2E | Chrome DevTools Protocol via Node.js 24 WebSocket |
| Code quality | Angular compiler, TypeScript compiler, Prettier |

## Integration Without Selected Provider

- **SMS OTP:** `SmsProvider` interface/adapter; no Vietnam SMS service selected. Mock/fake only for explicitly noted test/demo; never assumed real SMS verification.
- **Media storage:** Cloudflare R2 preferred, S3-compatible protocol; account, bucket, policy, cost unsettled.
- **SSR/SSG:** unsettled; prefer Angular client-rendered initially; revisit if listing SEO needed.

## Rules for Agents

- Only **Academic Phase 1**: Auth, User, Listing, Media, Chat, Transaction Proposal, Notification, Reminder; no Phase 2 Java/Spring Boot Admin.
- No adding/replacing frameworks, major libraries, service providers, or major version upgrades without approval.
- No NgRx, RabbitMQ, or microservices without new requirement. Keep Redis scope to current flows in Backend table.
- Keep REST API contract synced between Backend/Frontend; verify build, tests, real integration; installing a dependency is not feature completion.
- See business rules in `requirements/`, code structure in `structures/`, workflow in `workflows/DEVELOPMENT_WORKFLOW.md`.

Additional dependencies approved for Auth/User, exact locks: `argon2` 0.45.2, `jose` 6.2.17, `google-auth-library` 11.3.4, `redis` 6.3.1, `sharp` 0.35.5, `@aws-sdk/client-s3` 3.1167.0. Keep old dependency versions, especially Prisma 7.10.1. HTTP gateway is a separate config adapter for SMS/email; local storage dev/test only, production uses configured real S3-compatible storage. No backup system/dependency added.
