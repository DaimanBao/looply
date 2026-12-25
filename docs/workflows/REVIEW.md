# REVIEW — Review

## Inputs
- Source code passing TESTING + test results.
- ANALYSIS requirements, DESIGN solution, project rules.

## AI Agent Responsibilities
1. Review diff + potentially affected usages/dependencies; compare requirements, acceptance criteria, design. Never review whole repository by default.
2. Review architecture, responsibility separation, maintainability, error handling, security, authorization, performance as needed.
3. Check out-of-scope changes, duplicated code, unnecessary dependencies, secrets, data-loss risks.
4. Prioritize correctness, security, concurrency, regression; state location, impact, fix direction. Never re-review unchanged content without new evidence/risk; after fix review only new diff + affected parts.
5. Fix issues within agreed scope, then verify affected parts per [TESTING](TESTING.md), keeping valid PASS results. If design/business change needed, return to corresponding phase.

## Outputs
- Findings + handling status; conclusion whether ready for COMPLETION.

## Exit Criteria for COMPLETION
- No serious unresolved issues; changes after review verified.
- Never merge, push, or change repository rules without request.
