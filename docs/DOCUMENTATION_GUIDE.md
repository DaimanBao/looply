# Looply Documentation Guide

## 1. Purpose

Help agents find authoritative docs + update right files. Keep docs concise, clear, actionable, free of duplication.

## 2. Sources of Truth

| Topic | Owner |
|---|---|
| Mandatory agent rules | `AGENTS.md` |
| Overview, goals, Phase 1 scope | `docs/PROJECT_OVERVIEW.md` |
| Documentation organization + updates | `docs/DOCUMENTATION_GUIDE.md` |
| Approved technologies + versions | `docs/TECH_STACK.md` |
| Formatting + comment language | `docs/standards/CODE_FORMATTING.md` |
| Overall development workflow | `docs/workflows/DEVELOPMENT_WORKFLOW.md` |
| Functional/business requirements | `docs/requirements/FUNCTIONAL_REQUIREMENTS.md` + `docs/requirements/modules/` |
| Data design, relational model, constraints | `docs/database/` |
| HTTP contract + API conventions | `docs/api/openapi.json` (OpenAPI 3.1), `docs/api/CONVENTIONS.md` |
| Backend Core setup, run, test | `backend/README.md` |
| Root, Backend, Frontend structure | `docs/structures/` |
| Analysis, design, implementation, testing, review, completion | `docs/workflows/` |

## 3. Agent Rules

1. **MUST** read `AGENTS.md` + task-relevant docs before changing code.
2. **MUST** keep details in owning docs; others link instead of copying.
3. **MUST** update only owning docs affected by approved requirements/API/structure/technical decision change. Never sync docs without corresponding change.
4. **MUST** distinguish approved requirements, proposals, implementation status. Proposal ≠ decision.
5. **MUST** report missing/conflicting/code-inconsistent docs; never change approved business rules alone.
6. **SHOULD** use clear headings, tables, short lists. Prefer actionable info over long explanations.
7. **MUST NOT** create duplicate-purpose docs or rename/move existing docs without approved reason/scope.

## 4. Language and Format

- Concise technical English. Preserve technology names, identifiers, paths, commands, technical terms as needed.
- UTF-8 Markdown (`.md`) + agreed filename structure.
- Include examples only when clarifying required behavior.

## 5. Conflicts

Prioritize latest user-confirmed requirements + safety constraints in `AGENTS.md`. For conflicts, identify owning doc from Section 2. If still unclear or business/architecture change needed, ask before implementation.

## 6. Scope

Applies to all Looply Phase 1 docs. Never turn future plans into current-scope features.
