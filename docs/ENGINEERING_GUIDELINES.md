# Looply — Engineering Guidelines

**Scope:** Looply, Academic Phase 1 (client MVP) · **Version:** 1.0

Govern implementation, maintenance, testing, refactoring for production code, test code, config. Not a product specification. Agreed requirements/contracts remain authoritative; inspect repo before assuming any example/design implemented.

**Engineering philosophy:** Simple by Default. Explicit by Design. Secure by Necessity. Tested for Confidence. Refactored for Value.

## How to apply these guidelines

- MUST/MUST NOT = mandatory safeguards/constraints; Prefer/consider = context-dependent guidance.
- Preserve correctness, security, data integrity, agreed behavior, required performance. Simplicity cannot undermine them.
- Follow existing reasonable conventions/tools. Resolve conflicts/ambiguity with project owner; never invent business rules.
- Stack: Express.js, TypeScript, Angular, PostgreSQL, Prisma, modular monolith. No unsolicited stack/architecture changes.

## RULE-01 — Simplicity First: Pragmatic Clean Code

- Simplest solution meeting actual requirements. KISS/YAGNI; no speculative extensibility/infrastructure.
- Distinguish essential complexity (business rules, security, transactions, concurrency, realtime consistency) from accidental (wrappers, indirection, duplication, fragmentation). Preserve former; remove latter.
- Prefer direct/readable control flow and existing language/framework/DB capabilities. No pattern/abstraction/dependency/layer without concrete benefit.
- DRY/SOLID pragmatically. Shared code = genuinely shared responsibility; similar syntax alone no reason to merge business concepts.
- Keep code cohesive/maintainable. Never optimize for line count, file count, cleverness, hypothetical future.
- Keep necessary checks at trust boundaries; remove only verified redundant work. Comment unavoidable complex logic proportionally.
- Leave good code alone. Quality = correctness, clarity, maintainability, meaningful verification.

## RULE-02 — Explicit, Readable & Consistent Coding Style

### Readability and control flow

- Explicit ordinary TypeScript over clever expressions. Guard clauses/early returns clarifying main flow; avoid deep nesting/complicated ternaries.
- Business flows readable top-down. Meaningful intermediate vars when helpful, not every expression.
- Use `map`, `filter`, `find`, `some`, `every` for clear collection ops; `reduce` only when readable; `for...of` for multi-step logic when clearer. Prefer `async/await` for straightforward async.
- Extract functions only for meaningful responsibility, reuse, readability, testability. No arbitrary function/file length limits.

### Naming and formatting

- English identifiers. camelCase vars/functions, PascalCase classes/interfaces/types/enums, UPPER_SNAKE_CASE global constants/enum members, kebab-case filenames with meaningful responsibility suffixes. Respect framework conventions.
- Boolean names communicate intent (`is`, `has`, `can`, `should`). Avoid vague/excessively long names; use context.
- Follow [Code Formatting standard](standards/CODE_FORMATTING.md) and existing Angular/TS conventions. UTF-8, 2-space indent, print width 100. Double quotes Backend, single quotes Frontend via existing Prettier settings. Format only in-scope files; avoid unrelated line-ending changes.

### Types, comments and errors

- Preserve TS type safety. Infer obvious locals; explicit contracts at public/important boundaries when helpful. Avoid unnecessary complex generics, `any`, unsafe casts, non-null assertions.
- Project-owned source comments, JSDoc, TSDoc in Vietnamese. Keep identifiers, API names, error codes, generated comments, license headers, tool directives intact. Useful function comment per [AGENTS.md](../AGENTS.md); simple comments brief; explain non-obvious rules/edge cases/transactions/concurrency.
- Centralize error handling. Catch only for meaningful handling/recovery/context; no repetitive try/catch wrappers. Preserve public contracts during refactoring.

## RULE-03 — Code Structure & Architecture

- Retain modular monolith and feature-based organization. No full Clean/Hexagonal/DDD/microservices without agreed need.
- Backend default flow: Route/Middleware → Controller (HTTP) → Service (business rules) → Repository (data access) → Prisma/PostgreSQL. Not every module needs every layer. No generic base repositories or second ORM over Prisma.
- Organize by actual complexity; simple Reminder needn't mirror Auth/Chat. Split files for independent responsibility, meaningful reuse, testability—not uniformity/line counts.
- Modules own business logic. Access another module through public service/function, not internal repository. Controlled shared transactions/aggregate queries allowed for consistency; keep ownership explicit.
- Avoid circular dependencies. Fix responsibility/dependency direction before event buses/queues. Retain useful existing events.
- Keep module code local. Shared = genuine cross-cutting (errors, middleware, utilities, types, constants); config/infrastructure clear ownership. No dumping grounds.
- Classes/functions/interfaces/DI/patterns are tools, not ceremony. No pass-through managers/handlers/adapters/factories without distinct responsibility.
- Angular feature-based. Components coordinate UI; services handle API access/shared logic/state; backend authoritative. Prefer local state, Reactive Forms, suitable RxJS/signals. No unnecessary global stores, component fragmentation, wholesale reactive conversions.
- Preserve realtime sync, reconnect, deduplication. Use DB constraints/transactions/queries where appropriate without moving all business logic into DB.
- Add deps/infra only for actual value. Don't reinvent proven security/validation libraries to reduce package count. Keep test architecture simple/isolated.
- Design for current requirements and reasonable change, not speculative Academic Phase 2/graduation features. No unauthorized schema/migration changes.

## RULE-04 — Business Logic & Data Handling

### Requirements, ownership and state

- Requirements first: inputs, conditions, data changes, outcomes, side effects. Data-oriented thinking when clarifying, not mandatory every feature.
- Single source of truth. No redundant derived fields unless justified by performance, history, temporal semantics.
- Frontend validation = UX; backend validation/authorization enforce rules. Controllers handle HTTP, services own decisions, repositories own queries, DB constraints enforce integrity. Validate independently at distinct trust boundaries; avoid repeated validation of trusted internal contracts.
- Natural flows: retrieve → validate → execute → required side effects → return. Explicit state transitions/simple enums/conditions before state-machine framework.
- Handle real edge cases from requirements, security, integrity, concurrency. No invented features/policies.

### Data access and consistency

- Use DB filtering, projection, ordering, pagination, aggregation, batch ops where appropriate. Avoid N+1 and unnecessary transfer; don't force single query when clarity/consistency suffers.
- Use unique constraints, FKs, DB guarantees. Application prechecks alone don't prevent concurrent conflicts.
- Transactions for atomic business changes (e.g., proposal/listing changes or refresh rotation where applicable). Avoid slow external calls, uploads, socket ops inside transactions.
- Concurrency via atomic conditional writes, constraints, transactions, locking/isolation as justified. No distributed locks/queues by default.
- Separate core state changes from side effects. Emit success events after commit where appropriate; preserve required delivery guarantees; never silently discard failures. No outbox/event framework without need.
- Idempotency where retries/duplicates matter. Prefer naturally idempotent state changes; no universal idempotency keys.
- Cross-module consistency via clear public APIs/shared DB transactions. No internal HTTP/Saga/distributed transaction framework by default.

### Contracts and performance

- Meaningful DTOs, minimal transforms. Explicitly select safe response fields; never expose sensitive/internal fields via raw ORM models.
- Centralized meaningful errors; preserve status codes/API contracts. No error class per resource without benefit.
- Remove unnecessary work; measure relevant bottlenecks before caches/Redis/queues/infra.
- MUST NOT change schema, migrations, constraints, indexes, or reset DBs without authorization. Propose justified changes separately.
- Preserve business behavior, authorization, realtime semantics, data integrity during refactoring. Report genuine bug fixes separately; never silently change requirements or keep known security flaws as intended.

## RULE-05 — Security & Reliability

### Security boundaries

- Risk-based security. Never trust client identity, permissions, HTTP input, socket payloads, file metadata. Derive actor from authenticated context.
- Centralize authentication; enforce resource-level authorization at business boundary. No speculative RBAC/ABAC/permission engines.
- Follow approved [Auth requirements](requirements/modules/AUTH_REQUIREMENTS.md) for token lifetime, refresh rotation, revocation. Access-token auth validates current server-side session. Logout revokes session + refresh token; later auth rejects revoked session tokens. Treat password login, per-IP Auth traffic, re-auth, OTP as separate limits. Product thresholds/revocation changes need authoritative requirements + owner decision. Verify expiry, revocation, reuse, rotation per approved policy.
- Vetted password hashing (appropriate Argon2id/bcrypt config), JWT libs, cryptographically secure randomness. Protect stored refresh tokens with appropriate hashing. No plaintext passwords, Base64 as security, plain SHA-256 password hashing, custom crypto. Don't replace safe existing library without reason.
- Validate untrusted body/query/params/socket/files and external responses; allowlist writable fields; never pass unvalidated bodies to DB writes.
- Address SQL injection, XSS, CSRF, IDOR, mass assignment, path traversal, brute force, sensitive-data exposure, SSRF. Framework defaults don't replace security review.
- Classify public/private/internal data per requirements. Never expose password hashes, refresh-token hashes, OTPs, secrets. Phone/email visibility follows product policy.
- Proportionate rate limits on sensitive/abuse-prone ops. In-memory limits may suffice for single-instance demo; shared storage requires real deployment need.
- Uploads: size/count/type limits, inspect actual content where appropriate, safe generated paths/names, prevent execution, authorize modification/deletion, clean failed temporary files.
- Sockets: authenticate connections, validate events, authorize room/resource/recipients, share business logic with HTTP where appropriate, enforce token expiry/revocation policy.

### Configuration and reliability

- Centralize/validate env config. No hardcoded secrets, tracked real `.env`, secrets in logs. Use safe `.env.example` placeholders + separate test settings. Rotate/revoke exposed secrets; deletion alone insufficient.
- HTTPS in deployment, appropriate CORS, security headers, body limits, cookie flags (HttpOnly/Secure/SameSite), CSRF per auth design. CORS is not authorization.
- Fail fast on missing mandatory config; safe defaults only optional settings. Handle ordinary request failures without crashing.
- Centralize safe client errors + useful server logs. Never expose stacks, SQL, internal paths, config, passwords, OTPs, tokens, auth headers. Appropriate log levels; don't log every function.
- Preserve integrity on DB/upload/network/realtime failures. Roll back atomic ops, handle reconnect/recovery, never report false success or swallow required failures.
- Bound retries/timeouts; retry only suitable transient failures; never retry validation/auth errors. Treat refresh rotation and duplicate-prone writes carefully. No generic retry framework by default.
- Manage resources/graceful shutdown: stop accepting work, bounded drain, close connections, clean listeners/timers/subscriptions, avoid redundant Prisma clients.
- Defensive programming at real trust boundaries. TS types don't validate runtime input. Remove only verified redundant checks.
- Test meaningful negative security cases: invalid/expired tokens, unauthorized resources, rotation/reuse/concurrency, invalid input, rate limits, uploads, sockets, sensitive response fields.
- Never weaken security to simplify code. Report security defects, impact, fixes, verification explicitly. No speculative distributed security infrastructure.

## RULE-06 — Testing & Quality Assurance

**Test for confidence, not coverage.** Testing part of development; TDD optional.

- Choose unit/integration/API/E2E by risk/responsibility. No mandatory ratio or test per trivial function. Test behavior/contracts, not incidental implementation details.
- Prefer Arrange–Act–Assert, clear English behavior-oriented `should ...` names, shallow meaningful grouping. Cover happy/negative paths and relevant edge cases incl. security/concurrency.
- Use mocks/stubs/spies/fakes/fixtures/seeds purposefully. Never mock logic under test or claim real DB guarantees from mocked results. Keep fixtures minimal/valid/readable/reproducible.
- MUST verify separate authorized test DB/environment before mutating integration tests. `_test` suffix alone insufficient. Never reset dev/prod data, run unauthorized migrations, or send real OTPs by default. Report BLOCKED if isolation unverifiable.
- Tests independent/deterministic. Control time/randomness; wait for actual events not arbitrary sleeps. Multi-step E2E scenarios may share state within one test.
- Assert meaningful outcomes/errors/persisted changes/required side effects. Coverage diagnostic, not 100% target; prioritize important untested branches.
- Real PostgreSQL integration tests for relevant queries, constraints, transactions, concurrency. API tests cover controllers/middleware without duplicative unit tests.
- Angular tests prioritize auth state, refresh interceptors, guards, meaningful forms, chat/realtime state, user interactions. E2E covers key complete flows; not every case.
- Manual/visual testing remains valuable for layout/responsiveness/UX. Build success isn't visual correctness. Report unperformed checks.
- Run relevant type checks, lint, formatting checks, builds, Prisma validation, dependency audits via existing tooling. No weakened config or unjustified suppressions to pass.
- Keep test code clean/simple as production. Prefer existing frameworks; no elaborate infrastructure/redundant assertions/helpers.
- Before refactoring establish baseline; distinguish pre-existing failures. Add characterization tests for important behavior aligned with requirements, not to legitimize defects. Run targeted tests after changes, full regression after whole-project refactor.
- MUST NOT weaken assertions, change expected results, skip failing tests, lower thresholds to conceal defects. Explain legitimate test corrections.
- Report actual execution: PASS, FAIL, BLOCKED, NOT RUN, SKIPPED, with scope/counts, failures, limitations. Never infer PASS from reading code.

## RULE-07 — Refactoring & Technical Debt Management

**Refactor for value, not perfection.**

### Audit and decisions

- Understand requirements, implementation, dependencies before editing. Whole-project refactor: audit backend, frontend, architecture, business logic, DB, security, shared code, deps, tests, config, docs first. Graphify/static tools assist, don't replace source inspection.
- Treat code smells (dead code, duplication, deep nesting, excessive abstraction, god classes, long methods, feature envy, shotgun surgery, speculative generality, middlemen, data clumps, magic values, coupling, cycles, inconsistent naming, redundant defensive checks) as investigation signals, not automatic defects.
- Choose KEEP, SIMPLIFY, CONSOLIDATE, REORGANIZE, REWRITE, REMOVE based on demonstrated value/risk. Keep good code; rewrite internal implementation only when justified/verifiable. No default wholesale rewrite.
- Verify dead code against imports, dynamic loading, DI, decorators, routes, scripts, config, public contracts, requirements. Don't delete endpoints/DB fields solely because frontend doesn't use them.
- Simplify control flow, unjustified abstractions, fragmentation, naming, comments via RULE-01–03. Consolidate genuinely shared logic, not identical syntax.
- Verify dependency usage before removal. No gratuitous upgrades/replacement of vetted security libs. Preserve UI/UX/reactive behavior; improve queries without unauthorized DB changes.
- Distinguish refactoring (behavior-preserving), bug fixes, optimization, feature work, architecture changes, DB changes, dependency upgrades, formatting. Report overlapping categories explicitly; no hidden scope expansion.

### Priorities and execution

| Priority | Meaning |
|---|---|
| P0 Critical | Serious security, data loss, system-blocking; prioritize immediately |
| P1 High | Incorrect business behavior or high-risk maintainability/architecture |
| P2 Medium | Meaningful duplication, indirection, readability/maintenance debt |
| P3 Low | Minor naming/formatting/low-impact; defer when appropriate |

- Audit globally, plan controlled groups by dependencies/impact, test/review each group. Possible grouping: shared infra, Auth/User, Listing/Media, Chat, Notification/Reminder, frontend, cross-module integration; determine actual order after audit.
- Preserve stack/scope. No unsolicited Redis, RabbitMQ, architecture replacement, new features.
- Compare meaningful before/after evidence: complexity, duplication, file/dependency counts, cycles, queries, test/build results, measured perf where relevant. Metrics diagnostic; fewer lines/files don't prove better code.
- Check Git branch/status before changes; preserve user work; review diffs. MUST NOT overwrite unrelated changes, destructive Git ops, or commit/push/merge/PR without authorization.
- Update only necessary docs reflecting implementation/setup/architecture/contracts/tests. Avoid doc proliferation.
- Report initial findings, scope, changes/rationale, removals, preserved behavior, separate bug fixes, actual checks, remaining debt, limitations, final status.
- Stop when meaningful in-scope issues resolved, code understandable, required checks pass, behavior/security/integrity preserved, remaining debt documented, further changes low value. No perfection/cosmetic churn.

## Execution workflow (not an additional RULE)

1. **Analyze:** inspect requirements, source, repo state, baseline checks; full refactor: complete audit before editing.
2. **Design:** simplest justified solution; plan affected groups, risks, verification.
3. **Implement/Refactor:** controlled in-scope changes, preserve user work.
4. **Test:** write/update meaningful tests; run applicable checks safely.
5. **Code Review:** inspect diffs, behavior, security, integrity, maintainability.
6. **Fix:** resolve in-scope issues; distinguish bug fixes from refactoring.
7. **Regression Test:** rerun affected checks; full regression for whole-project refactor.
8. **Documentation:** sync necessary docs.
9. **Final Review:** verify Definition of Done + remaining risks.
10. **Report:** actual evidence + final status.

Proceed autonomously between phases within agreed scope. Stop for genuine blockers, unsafe ops, consequential unresolved requirements, or decisions requiring owner approval. Don't stop merely to approve routine in-scope work. Audit-only task: don't edit implementation.

## Definition of Done

- [ ] Agreed requirements/scope satisfied; no unauthorized features/architecture changes.
- [ ] Applicable RULE-01–07 principles met; implementation/diff reviewed.
- [ ] Necessary tests written/updated + required tests actually executed successfully.
- [ ] Relevant type checks, builds, quality checks pass.
- [ ] No known regression in affected scope; security/data integrity preserved.
- [ ] Necessary docs synchronized; user work preserved.
- [ ] Decisions, actual verification, limitations, remaining issues reported honestly.

Use **COMPLETE** only when mandatory criteria met; **PARTIAL** when work/required verification remains; **BLOCKED** when obstacle prevents continuation/completion. Skipped/unexecuted required check is not pass.

## Maintenance of these guidelines

These seven rules are agreed current engineering standard, not immutable universal rulebook. Apply proportionately to Looply scope. Revise deliberately with owner when requirements/evidence justify. Examples/suggested techniques aren't findings about current repo. Document doesn't authorize migrations, infra changes, new product behavior.
