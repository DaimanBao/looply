# Backend CI — GitHub Actions

## Scope and Trigger

Workflow [`backend-ci.yml`](../../.github/workflows/backend-ci.yml) runs job `Backend checks` on PR to `develop`/`main`, or push to either branch. Chrome smoke reuses job's services, migrations, Prisma Client, FFmpeg/FFprobe. [Frontend CI](../../.github/workflows/frontend-ci.yml) independently checks types, unit/component, production build.

Job uses Ubuntu, Node.js 24, PostgreSQL 17, Redis 7.4 per run. Token has only `contents: read`; checkout doesn't persist credentials for later steps. Job timeout 15 minutes.

## Database and Safety

- PostgreSQL service creates fresh `looply_test`; health check `pg_isready` with timeout + retries.
- `DATABASE_URL` + `TEST_DATABASE_URL` both target runner service. User/password in YAML are temporary public CI-container values, not secrets or dev-machine DB info.
- After `npm ci`, workflow reuses [`getTestDatabaseUrl` + `verifyTestDatabase`](../../backend/tests/helpers/test-database.ts): require PostgreSQL URL with exact DB name, both URLs match, `SELECT current_database()` returns `looply_test` before migration.
- Migration only via `prisma migrate deploy --config prisma7.config.ts`; no reset, db push, seed, or dev/prod access.
- Integration tests keep existing helpers/fixtures: verify DB on real connection, use transactions + rollback. Never loosen schema/migrations/test expectations for CI.
- CI container has no persistent data volume; each job starts with fresh DB.
- Auth/User integration tests use `TEST_REDIS_URL` targeting separate Redis service DB `/15`; helper verifies actual DB via CLIENT INFO; each fixture has UUID namespace; only SCAN/DEL namespace, never FLUSHDB. No real Google/SMS/email/S3 credentials needed in CI; fakes only at provider boundary; Google SDK still tests RSA signature/claims.

## Check Sequence

Steps 1–9 run in `backend/`:

1. `npm ci` installs exact dependencies from `backend/package-lock.json`. Provision FFprobe/FFmpeg via `node ../scripts/setup-video-tools.mjs ../.video-tools`: download Windows/Linux x64 artifacts pinned by source build, verify SHA-256 before extraction, verify version, export paths via `GITHUB_ENV`. Unit/integration video tests use real executables; no skip when tools missing.
2. Verify actual Prisma CLI, `@prisma/client`, `@prisma/adapter-pg` versions all `7.10.1`, then show `prisma --version`.
3. `npm exec -- prisma validate --config prisma7.config.ts`.
4. `npm exec -- prisma generate --config prisma7.config.ts` creates Git-ignored client needed for typecheck/build/Prisma integration test on fresh checkout.
5. Verify CI database as above.
6. `npm exec -- prisma migrate deploy --config prisma7.config.ts` applies full migration history to fresh DB.
7. `npm test`, `npm run test:api`, `npm run test:integration`.
8. `npm run typecheck` + `npm exec -- tsc --project tests/tsconfig.json`.
9. `npm run build`.
10. In `frontend/`: `npm ci`, test env loading, `npm run test:e2e -- --smoke`. Use preinstalled Google Chrome on runner [Ubuntu](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md#browsers-and-drivers); print version before run; pass path via `CHROMIUM_PATH`.

Chrome smoke runs four sequential scenarios: guest discovery/detail + MP4 playback; login + create Listing with image/video; message from Listing + realtime notification; open Inbox on restored session; profile/Reminder across two tabs. Harness uses Angular dev server with proxy, verified PostgreSQL/Redis test fixtures, fake SMS/email, private local storage. Job uses CI env vars directly, no `backend/.env`. On failure keeps JSON + screenshots from executed steps for 7 days. Other flows run via [full browser regression](../testing/LOCAL_TEST_GUIDE.md#6-chrome-e2e).

Backend Core adds script `test:api`, config `vitest.api.config.ts`, separate API integration step. Prisma config, unit/DB test config, DB helpers unchanged. Workflow passes separate env + names actual Prisma config. CI stops at failed step; never skips/auto-fixes tests.

## Workflow Verification

Local setup evidence 12/11/2026 before Backend Core: replayed all 11 YAML `run` steps on Linux container `node:24-bookworm` (Node.js 24.22.3) + fresh PostgreSQL 17. Backend fetched from Git; no `.env`, `node_modules`, or generated client copied from dev machine. Workflow now has API test step; Backend Core evidence in [`backend/README.md`](../../backend/README.md).

| Check actually run | Result |
|---|---|
| `actionlint` on workflow | PASS |
| `npm ci` + three Prisma package checks | PASS; all `7.10.1` |
| Prisma validate/generate | PASS on Linux |
| DB guard before migration | PASS; test URL + actual DB both `looply_test`. Simulated mismatched URL or `looply_dev` target rejected before migration |
| Migrate deploy on fresh PG container | PASS; applied `0001_init`, `0002_fix_media_duration`, `0003_reject_nan_prices` |
| Unit / Database Integration Test | PASS: 1/1 unit, 337/337 integration, 16 integration files |
| Typecheck source / source+test / build | All PASS |

- Use `actionlint` for GitHub Actions syntax/semantics incl. action inputs + YAML shell scripts.
- Can try backend commands on temporary Node.js 24 + PostgreSQL 17 with both URLs set to `looply_test`. Never copy CI URL to existing local DB.
- Local rehearsal doesn't replace GitHub run: PR/push trigger, action downloads, Ubuntu runner env, token permissions, service image pull, PR check display confirmed only by real GitHub Actions run.
- Workflow doesn't set branch protection/required checks. After successful run, requiring `Backend checks` before merge needs separate approved repo config.
- Vitest warning about ESM syntax in CJS config still appears but doesn't fail tests; Vitest config unchanged in this scope.

References: [PostgreSQL service on GitHub Actions](https://docs.github.com/en/actions/tutorials/use-containerized-services/create-postgresql-service-containers), [setup-node v6 + cache-disable option](https://github.com/actions/setup-node/tree/v6), [actionlint](https://github.com/rhysd/actionlint).
