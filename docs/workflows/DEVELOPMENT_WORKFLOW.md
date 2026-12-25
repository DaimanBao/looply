# Looply — Development Workflow (Academic Phase 1)

## Purpose

Lean Development Workflow maintaining implementation quality, testing, security, maintainability while avoiding work adding no evidence. Verify work within Academic Phase 1 scope.

## Context and Implementation

- Read only applicable rules + directly relevant docs, code, tests, contracts. Search specific file/symbol/usage; never scan repo by default.
- Reuse info established in session unless changed or required details missing.
- Before editing, briefly identify impact, responsibility boundaries, verification. Implement clear requests directly; no long plans/reports/separate phase artifacts required.
- Never refactor out of scope, expand features, or change business rules/technologies/architecture alone.
- Ask only for blockers/decisions needing approval. Continue authorized independent work while waiting.

## Quality Workflow

Default: **Implement → Targeted Tests → Final Self-Review → Fix → PR/CI**. Review final diff in same task, fix discovered issues, rerun only affected checks. No second review prompt. PR/push follow granted Git permissions; no merge without approval.

1. [ANALYSIS](ANALYSIS.md): clarify requirements + acceptance criteria.
2. [DESIGN](DESIGN.md): choose solution fitting requirements/architecture.
3. [IMPLEMENTATION](IMPLEMENTATION.md): implement + basic checks.
4. [TESTING](TESTING.md): run tests + record actual results.
5. [REVIEW](REVIEW.md): review business behavior, architecture, security, quality.
6. [COMPLETION](COMPLETION.md): confirm completion + update docs.

Responsibilities, not six required report/approval rounds. Combine analysis/design/implementation when request clear. Read detailed guidance only when needed; every task needn't read whole workflow.

## Phase Transitions

- Advance only when current-phase outputs + exit criteria met.
- Missing info/consequential business decision: report question; never guess.
- Defect/discrepancy: return to relevant phase, fix, retest + review affected work.
- Finished code alone ≠ completion; provide suitable execution/test evidence.
- Meet all quality responsibilities. Reuse valid verification from TESTING; don't restart whole workflow when only part affected.

## Verification and Documentation

- Apply [Risk-Based Targeted Testing](TESTING.md); never default local full suite or repeat still-valid PASS results.
- Update only owning docs whose content actually changed per [Documentation Guide](../DOCUMENTATION_GUIDE.md). Never bulk-sync docs/create unnecessary interim reports.
- Documentation-only changes: check Markdown, relevant links, `git diff --check`; no unit/integration/API tests/builds. If docs change contract/executable instructions, add corresponding spec/content check.
- Formatting/comments: review diff for behavior changes; no separate Backend test. If splitting Angular templates/styles, run one build + targeted tests for affected components, not full suite/E2E by default.

## Scope and Reporting

- Follow [TECH_STACK](../TECH_STACK.md), functional requirements, relevant structure docs; implement only Academic Phase 1.
- Concise progress updates for findings, blockers, major direction changes; don't narrate every action. Final handoff covers key changes, checks/results, risks/open items, PR if applicable. Distinguish local/CI/unrun checks; never invent results.
- No push/merge/destructive data ops without authorization.
