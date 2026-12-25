# Code Formatting and Comments

Applies to Looply-owned Backend, Frontend, utility, test code. Follow [Frontend Structure](../structures/FRONTEND_STRUCTURE.md); never change logic/architecture for formatting alone.

## Code Formatting

- UTF-8 + two-space indentation. Consistent spacing, line breaks, blank lines; one blank line between methods.
- Never put multiple statements/methods on one line. Break long objects, callbacks, expressions for readability.
- Use existing Prettier in `frontend/node_modules`; add no dependencies: `node frontend/node_modules/prettier/bin/prettier.cjs --write <files>` from repository root. Backend + scripts use `--print-width 100 --end-of-line lf` with default double quotes; Frontend uses `frontend/.prettierrc` (100 chars, single quotes, Angular parser for HTML).
- Format only in-scope files. Never edit generated/third-party code, lockfiles, historical migrations. For Prisma/SQL, change formatting/comments only when needed, preserving semantics/syntax.

## Comments

- Project-owned + new Backend/Frontend comments, JSDoc, TSDoc in Vietnamese. Explain useful purpose, rules, rationale.
- Preserve identifiers, API names, error codes, necessary technical terms. Never translate license headers, generated comments, machine-readable directives such as `@ts-expect-error`, `eslint-disable`, `prettier-ignore`.
- Follow function-comment requirements in [AGENTS.md](../../AGENTS.md); avoid redundant comments, keep useful explanations.

## Angular

- UI pages use `templateUrl`. Move long templates + multiline styles to adjacent `.html`/`.scss` files; very short component templates/test hosts may remain inline.
- Preserve existing filenames + feature structure when responsibilities correct. Add `.scss` only for component-specific styles, `.spec.ts` only for meaningful tests; never create empty files to complete a set.
- Preserve bindings, routing, API integration, Signals, RxJS, SSR/hydration. No abstractions/business-behavior changes in formatting tasks.

## Verification

Follow [Testing](../workflows/TESTING.md): formatting/comment-only changes require diff review + `git diff --check`, not Backend regression tests. After splitting Angular files, run one build + targeted tests for affected templates; don't default to full suite/browser E2E. Don't rerun still-valid checks whose relevant state unchanged.
