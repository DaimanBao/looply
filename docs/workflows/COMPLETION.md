# COMPLETION — Work Completion

## Inputs
- REVIEW findings, source code, final test results.

## Agent Responsibilities
1. Use current REVIEW findings + verification to confirm scope/acceptance criteria. Never repeat review/tests without change or new risk.
2. Update relevant docs when functionality, APIs, structure, execution steps actually change; never duplicate content.
3. Summarize changed files/functions, checks actually run, results, remaining issues.
4. Explain how to run/verify completed work when needed; never claim functionality without evidence.
5. Finish only when result meets requirements. Otherwise state why + return to appropriate phase.

## Outputs
- Concise handoff: **implementation/changed files — checks + results — risks/open items — PR, if any**. Documentation-only work reports doc checks instead of app tests; omit inapplicable items.
- Readiness for next task.

## Principles
- Never commit, merge, push, deploy production without authorization.
- Completing one task ≠ Academic Phase 1 complete.
