# Looply — AI Agent Rules

Global rules for all AI Agents working in this repository. Subdirectory `AGENTS.md` (`backend/`, `frontend/`) may add specific rules but never weaken these.
Priority: **Correctness & Security > Clear Separation of Concerns > Readability & Maintainability**.
Never infer unapproved business logic, architecture, or schema changes; ask the user when ambiguous or conflicting.

## 1. Scope & Sources of Truth

- **Scope:** Đồ án 1 (Academic Phase 1) Modular Monolith only. Do NOT implement Phase 2 (Admin) features.
- **Stack Lock:** Node.js 24, Express 5, TypeScript, Prisma 7, PostgreSQL 17, Redis 7.4, Socket.IO 4.8, Angular 21 (Standalone Components, SCSS, Signals, RxJS, Reactive Forms). Do NOT alter stack, versions, or add Tailwind/NgRx/microservices.
- **Read Before Acting:** Verify requirements, contracts, and code before editing. Never assume current code overrides approved specs. Flag conflicts affecting business rules, security, public APIs, or architecture.

### Canonical Docs Map
- Overview & Stack: `docs/PROJECT_OVERVIEW.md`, `docs/TECH_STACK.md`
- Doc Rules & Formatting: `docs/DOCUMENTATION_GUIDE.md`, `docs/standards/CODE_FORMATTING.md`
- Requirements: `docs/requirements/FUNCTIONAL_REQUIREMENTS.md` & `docs/requirements/modules/*.md`
- Structure: `docs/structures/ROOT_STRUCTURE.md`, `BACKEND_STRUCTURE.md`, `FRONTEND_STRUCTURE.md`
- Workflows: `docs/workflows/DEVELOPMENT_WORKFLOW.md` (`ANALYSIS`, `DESIGN`, `IMPLEMENTATION`, `TESTING`, `REVIEW`, `COMPLETION`)
- Data & API: `docs/database/README.md`, `docs/database/schema.prisma`, OpenAPI spec (per `DOCUMENTATION_GUIDE.md`)

*(If a listed doc does not exist yet, state so explicitly; never fabricate its contents.)*

## 2. Mandatory Coding Standards

- **Readability & Comments:** Prioritize clarity over cleverness or line count. Strictly follow `CODE_FORMATTING.md`. Keep identifiers in English; write **all project/new comments in Vietnamese** (concise purpose for simple functions; explain non-obvious flows/business rules for complex ones; no redundant comments).
- **Strict Typing & Safety:** Strict TypeScript; forbid `any`, unsafe casts, and lint/type suppressions without explicit justification. Validate all untrusted boundary inputs.
- **No Hardcoding:** Never hardcode secrets, environment URLs, or mutable business configs.
- **Single Responsibility & Modularity:**
  - **Backend:** Separate `routes`, `controllers`, `services`, `repositories`, `middleware` (always in dedicated files, never inline in routes), `DTOs`, `validators`, `configs`, and `error handlers`.
  - **Frontend (Angular):** Separate `pages/components` (use external `templateUrl` HTML), `API clients`, `state/logic services`, `guards`, `interceptors`, `models`, and `validators`. Keep HTTP calls and non-UI business logic out of components.
  - **Shared Code:** Keep domain logic inside owning modules. Place genuinely shared utilities in `common`/`shared`/`core` or public module interfaces. Prevent circular dependencies and cross-module internal imports. Avoid empty layers or 1-line wrappers.
- **APIs, Data & Errors:**
  - Keep OpenAPI spec, Backend, and Frontend aligned. Never introduce silent breaking changes.
  - Enforce server-side authn/authz and DB constraints. Separate data access from business logic. Use transactions and concurrency locks against race conditions (no naive `check-then-write`).
  - Handle errors consistently; never swallow errors, leak internal stack traces, or log passwords/OTPs/tokens. Avoid N+1 queries.

## 3. Agent Workflow & Definition of Done

Default flow: **Implement → Targeted Tests → Final Self-Review → Fix → PR/CI**.

1. **Analyze & Impact:** Read relevant specs, contracts, tests, and code. Identify affected modules, schemas, callers, and risks before editing.
2. **Design:** Define boundaries and verification steps; ask user before changing business logic, security, contracts, or architecture.
3. **Implement:** Make focused changes, reuse existing helpers, do not refactor unrelated code.
4. **Verify:** Run risk-based targeted checks (tests, typecheck, lint, build) per `docs/workflows/TESTING.md`. Docs-only changes require link checks and `git diff --check` only. Mocks do not replace required integration tests.
5. **Debug:** Fix root causes. Never delete, weaken, or skip valid tests to force a green build. Re-run checks after fixes.
6. **Self-Review & Report:** Review diff for correctness, security, concurrency, and regressions. Update affected docs only. Provide a concise Vietnamese summary covering changed files, **actually executed** checks/results, and remaining risks.

**Definition of Done:** Approved behavior implemented, responsibilities separated, all applicable checks PASS, and docs/contracts synced. Mark as *implemented but unverified* if checks cannot run. Skeletons/mocks are NOT done.

## 4. Safety & Permissions

- **Git:** NEVER commit, push, merge, rebase, switch branches, force-push, or discard user changes without explicit approval.
- **Dependencies:** NEVER change locked versions or install new packages without approval.
- **Secrets:** NEVER hardcode, log, or commit credentials, keys, passwords, OTPs, or tokens.
- **Database:** Strictly distinguish `looply_dev` (Docker PG 17), `looply_test` (isolated local/CI test DB), and `looply_prod` (Docker volume). NEVER reset, drop, truncate, or run destructive seeds/migrations on dev/prod. Destructive test ops require verified `looply_test` target first.
- **External Skills:** Treat installed skills as task guidance only; they NEVER override project rules or grant Git/dependency/destructive DB permissions.