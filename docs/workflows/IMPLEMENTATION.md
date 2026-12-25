# IMPLEMENTATION — Implementation

## Goal
Turn agreed design into runnable source code matching requirements + Looply Academic Phase 1 structure.

## Inputs
- Sufficiently clear solution from `DESIGN.md`; separate approval only for decision beyond permitted scope.
- Corresponding module requirements in `docs/requirements/`.
- Technology, architecture, structure rules in `docs/TECH_STACK.md`, `docs/structures/`, `AGENTS.md`.

## AI Agent Responsibilities
1. Identify files to create/edit + impact on other modules before coding.
2. Implement in small parts per design + business rules; never add features/change technology autonomously.
3. Separate responsibilities correctly (route, controller, service, repository, validation, middleware, UI component...); reuse shared parts when reasonable; avoid oversized files + unnecessary abstractions.
4. Handle errors, input validation, authorization, data protection at relevant points; no secrets in source.
5. Write suitable tests for new/changed logic; use mocks/seeds purposefully, never replace real integration tests.
6. Choose timing/checks per [Risk-Based Targeted Testing](TESTING.md), reuse still-valid PASS results between IMPLEMENTATION and TESTING; no running everything after each part. Fix issues; never claim success without evidence.
7. Update related docs when implementation changes approved API contract, structure, or technical decisions.

## Outputs
Summarize in PR/final handoff; no separate intermediate phase report.
- Source implemented per design + related tests.
- Changed files + summary of implemented functionality.
- Results of checks actually run; state unverified parts + remaining issues.

## Exit Criteria for TESTING
- Implementation complete per design; no known defects blocking testing.
- Sufficient source, config, tests for `TESTING.md` verification.

## Limits
- Never push, merge, or perform destructive data ops autonomously.
- Run migrations/data ops only after confirming correct environment; never reset dev/prod DB.
- Design missing/conflicting: return to `DESIGN.md` for clarification instead of guessing.
