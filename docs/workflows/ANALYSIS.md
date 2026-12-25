# ANALYSIS — Requirements Analysis

## Purpose
Clarify **what to build** before design/coding. Provides input to `DESIGN.md`.

## Inputs
Read only directly relevant inputs per [Lean Development Workflow](DEVELOPMENT_WORKFLOW.md); reuse known info while current.

- User request + Academic Phase 1 scope in `docs/PROJECT_OVERVIEW.md`.
- Business rules in `docs/requirements/FUNCTIONAL_REQUIREMENTS.md` + relevant module docs.
- Existing code, database, API state if applicable.

## Agent Responsibilities
1. Identify goal, scope, requested functions; don't expand into Academic Phase 2.
2. Identify actors, primary flows, exceptions, inputs, outputs, business rules.
3. Inspect related components/APIs/data/modules for dependencies/regression risks.
4. Identify relevant authentication, authorization, validation, error-handling requirements.
5. Propose **verifiable** acceptance criteria per function.
6. Missing/conflicting/undecided requirements: state questions; **never treat assumptions as approved decisions**.

## Required Output
Briefly identify applicable items; keep in working context when request clear; separate report/file unnecessary:
- **Goal and scope:** included/excluded.
- **Business flow:** primary flow + important exceptions.
- **Rules and data:** constraints, access rights, data to handle.
- **Dependencies and impact:** related modules, APIs, database, UI.
- **Acceptance criteria:** conditions establishing completion.
- **Questions:** only unresolved points needing confirmation.

## Exit Criteria for DESIGN
- Key requirements clear + consistent with approved documentation.
- Business flows, constraints, acceptance criteria sufficient for design.
- Consequential unresolved decision: stop + request confirmation.

> ANALYSIS writes no code, selects no new technology, changes no agreed requirements. Update requirements docs only after change confirmed.
