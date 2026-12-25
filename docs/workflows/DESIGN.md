# DESIGN — Solution Design

## Purpose
Turn `ANALYSIS.md` findings into design meeting requirements + fitting Looply Academic Phase 1 architecture.

## Inputs
- Clear **ANALYSIS** requirements: business flows, rules, data, permissions, acceptance criteria. Separate approval unnecessary unless decision requires it.
- Relevant architecture, stack, project structure, existing code.

## Agent Responsibilities
1. Assign ownership to modules + identify components to add/change. Prefer reuse; never concentrate logic in one file.
2. Design processing flows, layer/module boundaries, error handling, edge cases.
3. Identify schema/relation/constraint/migration changes; never run destructive data ops.
4. Define relevant API contracts, DTOs, validation, authn/authz, realtime/background events.
5. Identify test cases + effects on existing functions.
6. Check design against approved requirements + technology; state unknowns; never invent business rules.

## Outputs
Keep design proportional to change risk. May combine with analysis + implementation under [Lean Development Workflow](DEVELOPMENT_WORKFLOW.md); long plan/separate design document unnecessary.
- Implementable design: planned components/files, processing flow, data, interfaces.
- Changes + required test cases.
- Decisions/blockers requiring confirmation, if any.

## Exit Criteria for IMPLEMENTATION
- Design meets ANALYSIS acceptance criteria + doesn't conflict with requirements/architecture.
- Issues affecting business rules, data, security resolved.
- Never write feature code during DESIGN; proceed only when design clear enough.
