# Local Test Guide — Looply

Practical guide for Windows PowerShell. Replace `<checkout>` in commands with Looply repository path.

## 1. Environments and Test Types

| Environment | Database | Config variable | Purpose |
| --- | --- | --- | --- |
| Development | `looply_dev` | `DATABASE_URL` | Run app, keep your trial data |
| Test | `looply_test` | `TEST_DATABASE_URL` | Integration tests create own data then roll back/cleanup fixture data |
| Production | `looply_prod` | `DATABASE_URL` at production | Real operational data; never use for tests |

Two local DBs may share PostgreSQL server but data + migration state independent. Applying migration to `looply_dev` doesn't update `looply_test`, and vice versa.

| Command (run in corresponding dir) | Check group | Main preparation |
| --- | --- | --- |
| Backend: `npm test` | Unit `src/**/*.spec.ts` | Dependencies, Prisma Client; real video tests need video tools |
| Backend: `npm run test:api` | API `tests/api/**/*.test.ts` | Dependencies + API test fixtures |
| Backend: `npm run test:integration` | Integration `tests/integration/**/*.test.ts` | Migrated test PostgreSQL, separate test Redis, video tools for video tests |
| Frontend: `npm test -- --watch=false` | Angular unit/component | Frontend dependencies; no Backend needed for mock-HTTP tests |
| Chrome E2E | UI flows with real local Backend + infra | Test PostgreSQL/Redis, Chrome, both dependencies |

Commands use prepared services/schema. Backend auto-loads required local config + `.video-tools/video.env` if present.

## 2. First-Time or New-Machine Setup

### 2.1 Check Tools and Dependencies

```powershell
cd <checkout>
node --version
npm --version
docker --version
```

Use pinned versions in [Tech Stack](../TECH_STACK.md), incl. Node.js 24. Start Docker Desktop before next steps.

If `node_modules` missing or lockfile changed, install locked dependencies:

```powershell
cd <checkout>/backend
npm ci

cd <checkout>/frontend
npm ci
```

No need `npm ci` before every test. If command fails, fix install error before continuing.

### 2.2 Start PostgreSQL and Redis

```powershell
cd <checkout>
docker compose up -d postgres redis
docker compose ps
```

Both services must run; wait healthcheck healthy. Compose defaults: PostgreSQL `5435`, Redis `6380`; use actual ports if changed.

Compose uses existing PostgreSQL volume `looply-rebuild_postgres_data`. If volume missing, see [Database README](../database/README.md) for setup; never delete volume or use `down -v` to fix errors.

### 2.3 Check Test Configuration

In `backend/.env`, ensure:

- `DATABASE_URL` still for `looply_dev`.
- `TEST_DATABASE_URL` PostgreSQL URL pointing to `/looply_test`, correct host, port, account with permissions on this DB. Never use `dbname` or `database` params to override target.
- `TEST_REDIS_URL` separate Redis database other than `/0`; default local config can use `redis://127.0.0.1:6380/15`.

Database `looply_test` must exist. If not, use pgAdmin/DBeaver to connect local PostgreSQL + create empty DB `looply_test` with owner matching test account. No need add users, listings, conversations manually.

Never share `.env` content, URLs with passwords, or tokens when sending error logs. Exported PowerShell vars may override `--env-file`; use new terminal if suspect stale config.

### 2.4 Verify Actual Target and Apply Migrations for Test

Run whole block in `backend`. Script reads `.env`, checks URL + `SELECT current_database()` before Prisma. `DATABASE_URL` overridden only in Prisma child process; doesn't edit `.env` or PowerShell env.

```powershell
cd <checkout>/backend

@'
const { Client } = require('pg');
const { spawnSync } = require('node:child_process');

// Verify actual database before applying test migrations.
async function main() {
  const value = process.env.TEST_DATABASE_URL;
  if (!value) throw new Error('Missing TEST_DATABASE_URL');
  const url = new URL(value);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      url.pathname !== '/looply_test' ||
      url.searchParams.has('dbname') || url.searchParams.has('database')) {
    throw new Error('Refusing a database URL outside looply_test');
  }
  const client = new Client({ connectionString: value, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    const result = await client.query('SELECT current_database() AS name');
    if (result.rows[0]?.name !== 'looply_test') {
      throw new Error('Refusing migrations outside looply_test');
    }
  } finally {
    await client.end();
  }
  console.log('Verified database: looply_test');
  const result = spawnSync(process.execPath, [
    'node_modules/prisma/build/index.js', 'migrate', 'deploy',
    '--config', 'prisma7.config.ts'
  ], { env: { ...process.env, DATABASE_URL: value }, stdio: 'inherit' });
  if (result.error || result.status !== 0) {
    throw new Error('Migration failed; do not start tests');
  }
}

// Report errors safely; never print connection URL or credentials.
main().catch(() => {
  console.error('Test database preparation failed. Check connection and migration output.');
  process.exitCode = 1;
});
'@ | node --env-file=.env -
```

Continue only when command succeeds. `migrate deploy` applies missing migrations, no reset/seed. After checkout contains new migration, rerun this step. Never run multiple integration suites or test migrations concurrently on same `looply_test`.

### 2.5 Generate Prisma Client

```powershell
cd <checkout>/backend
npx prisma generate --config prisma7.config.ts
```

Rerun when Prisma schema changes or dependencies installed if client not generated. Generate doesn't apply migrations.

### 2.6 Prepare FFmpeg/FFprobe

```powershell
cd <checkout>
node scripts/setup-video-tools.mjs
Test-Path .video-tools/video.env
```

Result must be `True`. Script provisions tools per pinned version/hash + creates machine-specific paths. If already prepared and tools work, no re-download. Details in [Backend README](../../backend/README.md#provision-ffprobeffmpeg).

## 3. Run Backend Tests

Commands here run in `backend/` and bootstrap the app automatically.

### Unit tests

```powershell
npm test
```

Only Chat policy when changing Chat logic:

```powershell
npm test -- src/modules/chat/chat-policy.spec.ts
```

### API tests

```powershell
npm run test:api
```

### Integration tests

Only Chat when verifying Chat:

```powershell
npm run test:integration -- chat-module.test.ts chat-realtime.test.ts
```

Full integration suite:

```powershell
npm run test:integration
```

Select scope per [Testing workflow](../workflows/TESTING.md).

Tests create data via fixtures, roll back or clean up own data. No need real accounts or seed development data to make tests PASS. Never use `FLUSHDB`, `migrate reset`, drop, or truncate DB to fix mass failures.

## 4. Run Frontend Tests

```powershell
cd <checkout>/frontend
npm test -- --watch=false
```

Chat only:

```powershell
npm test -- --watch=false --include="src/app/features/chat/**/*.spec.ts"
```

Watch mode: `npm test`. Current unit/component tests are not browser login + real DB flows.

## 5. Type Checks and Build

Run on source changes or pre-handoff; supplemental, don't replace behavior tests.

```powershell
cd <checkout>/backend
npm run typecheck
npm exec -- tsc --project tests/tsconfig.json
npm run build

cd <checkout>/frontend
npm exec -- ngc --project tsconfig.app.json --noEmit
npx tsc --noEmit -p tsconfig.spec.json
npm run build
```

Run each command + check result before next. Markdown-only changes: check content, links, `git diff --check`; no app build/tests.

## 6. Chrome E2E

Prepare dependencies for both packages, migration on `looply_test`, nonzero test Redis, video tools per section 2. Chrome required. Windows uses default Chrome install path; Linux/other locations set `CHROMIUM_PATH` to executable. Default ports 3000, 3101, 4200, 9229, 9230, 9231 must be free for full suite.

In `frontend/`:

```powershell
npm run test:e2e -- --smoke
npm run test:e2e
```

First runs CI smoke set. Second runs full Discovery, Management, Follow, Chat, Notification, Reminder, Auth/User. Run sequentially because fixtures share outbox + ports. Harness waits for API via dev proxy + Chrome DevTools. Pass test config via env vars or local `backend/.env`. Video tools use `.video-tools/video.env` automatically.

Reports/screenshots in `frontend/tmp/listing-e2e/` + `frontend/tmp/e2e/` (Git ignored). Smoke uses fake SMS/email + local storage. Full Auth/User suite uses HIBP password check with synthetic data + needs network. [Frontend details](../../frontend/README.md#kiểm-thử) · [CI](../workflows/CI.md).

## 7. When Tests Fail in Bulk

Read first error + setup/beforeAll before total FAIL count. Shared infra error can fail many tests; don't conclude code vs environment error before reviewing logs.

| Symptom | Next check |
| --- | --- |
| `TEST_DATABASE_URL is required` or `Missing TEST_DATABASE_URL` | Variable in `backend/.env`, current dir, env loading |
| `must use looply_test`, `Unsafe ... database`, `Refusing ...` | Target URL + actual DB name; keep safety guard, never switch tests to dev |
| `ECONNREFUSED`, connection timeout | Docker/service, host/port, firewall; determine PG vs Redis |
| Authentication failed or database does not exist | Connection account/permissions + `looply_test` existence |
| `P2021`, `P2022`, table/column does not exist | Test DB's own migrations + Prisma Client after generate |
| `TEST_REDIS_URL must select a dedicated nonzero Redis database` | Separate test Redis config, e.g. `/15`, not `/0` |
| Missing `.video-tools/video.env` for video tests | Run video tools setup from root; from `backend` path is `../.video-tools/video.env` |
| `MEDIA_VIDEO_UNAVAILABLE`, probe/FFmpeg error | Tools provisioned, env loaded, binary paths valid |
| Module/generated client not found | Dependencies matching lockfile + Prisma generate step |
| Wrong data assertion or HTTP status after successful setup | Specific test + redacted logs; may be real regression |
| E2E reports port in use | Stop your process holding required port + rerun harness |

After fixing root cause, rerun failed test file first. Tests excluded by targeted filter don't count as PASS. When reporting error, send command run, working dir, first error with secrets redacted.

## 8. Next-Run Checklist

- [ ] Choose correct test group + scope.
- [ ] Dependencies/Prisma Client match current code.
- [ ] Integration/E2E: PostgreSQL + Redis running.
- [ ] Integration/E2E: URL + actual DB is `looply_test`; test migrations updated; test Redis uses nonzero DB.
- [ ] Video tests: `video.env` + FFmpeg/FFprobe ready, env loaded.
- [ ] Never run two suites writing same test DB concurrently.
- [ ] Read results/exit code + first error; don't only check fail count.

Guide describes test operations, doesn't confirm a new run PASS. Backend config/env: [Backend README](../../backend/README.md), [Database README](../database/README.md); test selection policy: [Testing workflow](../workflows/TESTING.md).
