# FRONTEND STRUCTURE — Looply (Academic Phase 1)

## Goal

Reminder in `features/reminder/` includes API client/decoder, identity-scoped state, shell card. Reuses public `ProfileStore` to recompute after profile update; User continues owning contact/location forms. [Details](../api/REMINDER_DESIGN.md).

Organize Angular 21 + TypeScript **feature-first**, separating UI, state, API calls, display rules. Create only necessary files/folders.

```text
frontend/
├── src/
│   ├── app/
│   │   ├── app.config.ts          # Providers, HTTP, router
│   │   ├── app.routes.ts          # App routes and lazy loading
│   │   ├── core/
│   │   │   ├── auth/              # Client session, guard/interceptor
│   │   │   ├── http/              # API config, shared HTTP errors
│   │   │   ├── realtime/          # Socket.IO client and connection lifecycle
│   │   │   └── layout/            # Shell, header, navigation
│   │   ├── shared/
│   │   │   ├── ui/                # Reusable components without business logic
│   │   │   ├── directives/
│   │   │   ├── pipes/
│   │   │   └── utils/
│   │   └── features/
│   │       ├── auth/
│   │       ├── user/
│   │       ├── listing/
│   │       ├── media/
│   │       ├── chat/             # Includes transaction cards/proposals
│   │       ├── notification/
│   │       └── reminder/
│   ├── assets/                   # Static assets
│   ├── environments/             # Config without secrets
│   └── styles.scss               # Global styles, design tokens
├── e2e/                          # Playwright when implemented
├── package.json
└── angular.json
```

## Feature Template

```text
features/<feature>/
├── pages/                        # Route-bound pages
├── components/                   # Feature UI components
├── data-access/                  # HTTP client, DTO, adapter
├── state/                        # Signals/service state management
├── models/                       # Feature types and view models
├── <feature>.routes.ts           # Lazy-loaded routes when needed
├── public-api.ts                 # Export only interface needed outside feature
└── *.spec.ts                     # Tests beside source
```

Don't create unused folders. Large features may split by use case; avoid giant components/services.

## Page and Component Conventions

Apply feature-based + Angular Standalone Components for new development, incl. Listing UI. Example page in `features/user/`:

```text
features/user/
├── components/                   # Components reused within User
├── data-access/                  # API clients and adapters
├── pages/
│   ├── contacts.page.ts          # UI logic and state
│   ├── contacts.page.html        # Angular template
│   ├── contacts.page.scss        # Create only if custom styles
│   └── contacts.page.spec.ts     # Unit/component tests
├── state/                        # Shared state/store only when truly needed
└── public-api.ts                 # Feature public interface
```

Illustrative convention, not claim that files exist. Don't create empty folders/files to match diagrams.

- **Required:** UI Pages use `templateUrl` pointing to separate `.page.html`; TS holds no long HTML templates.
- Components with significant templates use separate HTML. Significant = multiple condition branches, loops, forms, multiple UI regions; small/simple components may inline template.
- Custom styles use SCSS when needed; no empty SCSS required. Test beside Page/component with `.spec.ts`.
- Page keeps local UI logic/state, coordinates interactions, calls service/store. Never put business logic in Page; client business logic belongs to feature service; invariants/authorization always enforced by Backend.
- HTTP/API calls belong to `data-access/` or suitable service; never direct HTTP in Page/component. Shared state in `state/` only for real sharing need; don't move all local state into stores.
- Feature-reusable components in `components/`; truly shared UI without feature business in `shared/ui/`. Cross-feature reuse via `public-api.ts`; never export all internals or create cycles.
- No over-abstraction, wrappers, or excessive file splitting; every file/layer must have real responsibility.

## Angular 21 Practices

- Standalone Components; prefer `inject()` for DI and strict TS typing incl. strict template checking. Validate untrusted data at API boundary.
- Prefer Signals for reactive UI state and `computed` for derived values; avoid storing computable state copies. RxJS for async streams, request cancellation, event coordination; manage subscription lifecycle.
- Reactive Forms for complex forms. Never switch to Signal Forms/new APIs just because they exist; add no state-management library.
- Prefer built-in control flow `@if`, `@for`; choose stable `track` key by data identity.
- Lazy load feature routes when appropriate (`loadChildren` for route group or `loadComponent` for Page); no unnecessary intermediate route.
- Write SSR-safe code though app currently client-rendered: never unconditionally access `window`, `document`, browser storage, or browser-only APIs during init/import; use platform guard or suitable lifecycle when needed. Doesn't enable SSR or change deployment decision in [Tech Stack](../TECH_STACK.md).
- Accessibility: semantic HTML, form labels, keyboard operation, focus management, appropriate error/loading announcements; ARIA when default HTML insufficient.
- Unit/component tests for important behavior/state; E2E for key user flows per [Testing Workflow](../workflows/TESTING.md). Never treat mocks as real integration evidence.

## Angular CLI and Scope

`frontend/angular.json` sets component style `scss`. Installed Angular CLI 21 component schema defaults: `standalone: true`, `inlineTemplate: false`, `skipTests: false`; no config change needed to generate standalone component with separate HTML/test.

Example run in `frontend/` for a new Page (illustrative name; don't rerun to recreate existing Page):

```powershell
ng generate component features/user/pages/example --type=page --flat --style=none --dry-run
```

Dry-run checks `.page.ts`, `.page.html`, `.page.spec.ts` before creation; remove `--dry-run` when actually implementing. Use `--style=scss` when custom styles exist. Small components may use `--inline-template` per rules above.

These conventions don't require bulk Auth/User refactor. Some old Pages still inline templates; splitting them needs a separate approved task. No bulk HTML/SCSS creation, no API/dependency/behavior changes in documentation standardization tasks.

## Current Auth/User

- `core/auth/`: in-RAM session Signals, single-flight refresh cookie, interceptor, lifecycle guards; no UI forms. `core/http/` keeps API prefix, DTO contract, public errors.
- `features/auth/`: API client, login/register/recovery pages, OTP/re-auth controls. `public-api.ts` entry for User forms reusing Auth verification.
- `features/user/`: API client, owner profile store, avatar, profile/contact/password/session/username/Follow/Block/deletion pages. `public-api.ts` lets Auth read User's Province catalog; never import pages/internal state.
- `shared/ui/` keeps only operation feedback/loading; `shared/validation/` keeps form validators; no ownership, linking, or deletion-state logic in shared.
- Routes lazy-load each page. Avatar loads bytes via HTTP stack then temporary Blob URL; never use image URL bypassing Bearer/Block. Profile/list pages react to route User ID changes and discard stale responses.
- App client-rendered, SSR off. Config/test/acceptance details in [Frontend README](../../frontend/README.md); future folders in the tree above not created without real responsibility.

## Listing Public Discovery Current (Phase 5A)

- `features/listing/pages/`: lazy-loaded Home discovery and detail, separate HTML/SCSS; coordinate form, route, display.
- `components/`: card/price, gallery/media, infinite scroll directive; HTTP bytes via API client; Blob URL belongs to media component lifecycle.
- `data-access/`: API + runtime decoder, public projections, checks media belongs to Listing; uses existing HTTP/Auth infra.
- `models/`: DTO + query/filter constraints; `state/`: page-scoped pagination store, request cancel/reset/dedupe/retry. Province catalog uses User public API.
- Guests use `/` and `/listings/:listingId`; no mutation/Follow/upload UI in Phase 5A. Behavior/tests/limits in [Frontend README](../../frontend/README.md#listing-public-discovery--phase-5a).

## Listing Management and Media — Phase 5B

- `listing/pages/`: My Listings, create/edit editor with separate HTML/SCSS; routes require ACTIVE account. `guards/` holds guard for leaving editor with draft or in-progress commit.
- `listing/state/listing-editor.ts` coordinates ownership, form, version, confirmation, mutation; `models/listing-form.ts` holds client validation; `data-access/` holds HTTP mutation, runtime decoder, public errors.
- `media/state/media-draft.ts` owns preview Blob URLs, upload/retry/cancel TEMP, draft manifest. Listing uses via `media/public-api.ts`; Media doesn't depend on Listing internals. Attached bytes continue via existing Listing delivery component.
- Membership/order/cover/video sent in same Listing mutation; cancelling editor doesn't delete ATTACHED media. Verification/limits in [Frontend README](../../frontend/README.md#listing-management-và-media--phase-5b).

## General Rules

- Page coordinates display; component focuses UI; data-access calls API; state manages state; no direct HTTP or complex business logic in template/component.
- Angular Signals for appropriate UI state, RxJS for async streams; no multiple sources of truth for same session/data.
- `core/` for singletons and app infra; `shared/` only reusable UI/utility, no feature business.
- Features never import another feature's internals arbitrarily; use designed public interface or shared service.
- Routes may lazy-load; guards improve UX but **backend always decides access**.
- No secrets in frontend; API data handles error, loading, empty states; SSR-safe when SSR enabled later.
- Unit/component tests and E2E for important flows; update checklist only after verified results.

## Notification and Chat

Notification has API/decoder/models, identity-scoped singleton store, center (bell/toast), and `/account/notifications` page with separate TS/HTML/SCSS. Store uses ChatRealtime via public API to share socket; reconnect/focus resyncs REST; stale responses and pagination invalidated by revision/identity. Chat page supports visibility heartbeat and navigating to old Message/card via existing keyset history.

Phase 5C adds shared `listing-follow` at card/detail, `data-access/listing-follow.api.ts`, identity-scoped singleton state. GET Discovery/Detail + followed list carry revision stamp so stale responses don't overwrite mutations. `/account/followed-listings` reuses `DiscoveryStore` with separate page source, keeps cursor/dedupe/retry, cancels old-account requests. Owner permission comes from User public API `/users/me`; no JWT decoding in UI. Evidence/limits in [Frontend README](../../frontend/README.md#follow-listing-và-tích-hợp--phase-5c).

## Chat Workspace and Presentation

`features/chat/pages/workspace.page.*` owns two-panel frame + native confirmation dialog; Inbox page is sidebar, Conversation page is child route. `InboxState` workspace-scoped holds filter, local search, keyset, identity; `ConversationState` owns conversation API/mutation/retry. `components/message-history.*` owns render/group/scroll/anchor, `chat-composer.*` owns textarea + keyboard, `transaction-card.*` only displays snapshot + emits processing intent. Pure date/group functions in `models/message-presentation.ts`. No HTTP or Proposal rules in presentation. API limits/evidence in [Frontend README](../../frontend/README.md#chat--inbox-ui-redesign--20112026).
