# TESTING — Testing

## Inputs
- Source code + tests from `IMPLEMENTATION.md`.
- Requirements + acceptance criteria from ANALYSIS, solution from DESIGN.

## Risk-Based Targeted Testing

- Choose scope from diff, acceptance criteria, risky affected dependencies. Run only changed-feature tests + regression-risk dependencies; never default to local full suite.
- Expand scope for shared code, contract/schema, wide-impact config, propagated defects, or unknown impact; state brief technical reason. Full suite only when risk/specific requirement demands.
- Don't rerun still-valid PASS tests on same code/tests/config/relevant env without new evidence. After fix, rerun failed test + possibly affected checks; keep valid results across IMPLEMENTATION, TESTING, REVIEW, COMPLETION.
- Reuse CI PASS for exact commit + required scope; don't repeat local full suite if CI covers it. Pending/failed/old/uncovered CI ≠ pass evidence.
- On bug fix, add reproducing regression test + run related targeted tests.
- **Documentation-only:** check Markdown, relevant links, `git diff --check`; no unit/integration/API tests or builds. Docs changing contract/executable content need corresponding spec/content check.
- **Formatting/comment-only:** review diff + `git diff --check`; no separate Backend unit/integration/E2E/regression tests. Splitting Angular template/style: run one build + targeted tests for affected components per [Code Formatting](../standards/CODE_FORMATTING.md); expand only on real defect/risk.

## Agent Responsibilities
1. Select type checks, lint, builds, runtime/API checks, tests by change type/risk; never run everything by default. Use existing commands; don't change dependencies/CI to enable tests. Record commands + actual results.
2. Unit tests for business rules; integration tests for APIs/database/authn/authz; E2E for critical user flows where applicable.
3. Check valid/invalid cases, errors, boundaries, access rights; never test happy path only. Never skip necessary security/authorization/transaction/data-integrity tests; verify rollback/constraints/concurrency when risk warrants.
4. Use mocks/seeds appropriately, never replace required integration tests with mocks. Use only verified dedicated test DB; never reset/lose dev/prod data.
5. On failure, find cause, fix within design, rerun relevant checks. If requirements/design must change, return to appropriate phase.

## Outputs
- Result per test group: passed, failed, not run + reasons.
- Remaining defects + verification evidence (commands, concise logs, commit/link for CI). Summarize in PR/final handoff; separate report unnecessary.

## Exit Criteria for REVIEW
- All required checks for change pass; no unresolved critical defects.
- Never report tests successful unless actually run.
