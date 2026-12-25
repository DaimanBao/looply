# Looply Project Overview

> **Purpose:** Summarize problem, goals, scope of **Academic Phase 1**. Detailed business rules, technology, workflows belong to dedicated docs.

## 1. Product and Problem

**Looply** is a web platform connecting people who want to **sell, exchange, or rent everyday items** with people seeking them. Serves general community, **not students alone**.

Addresses fragmented item/demand info: users post, discover, search, filter, follow, communicate in listing context. Phase 1 **supports connection and agreement**; no payment processing or real-world transaction guarantees.

## 2. Phase 1 Goals

- Build working demonstrable web app with integrated **Frontend, Backend, database**.
- Organize code by clear modules/responsibilities for discovery, reuse, testing, maintenance, extension.
- Keep Frontend/Backend **API contract consistent**; develop incrementally + verify actual results.

## 3. Users and Access

- **Guest:** view public listing lists/details; account-required interactions unavailable.
- **Authenticated user:** post/manage listings, follow, chat, manage profile, use permitted interactions.
- **Lister / interested user:** contextual roles, **not separate account types**.

## 4. Functional Scope

| Group | Main functions |
|---|---|
| **Auth** | Register/sign in using approved methods; verify identity; manage sessions. |
| **User** | Manage profiles, contact info, user interactions. |
| **Listing** | Create, view, edit, hide/show, manage status; search, filter, follow listings. |
| **Media** | Manage listing photos/videos and related content. |
| **Chat** | Listing-based or direct conversations with realtime support. |
| **Transaction Proposal** | Create/manage transaction proposals under approved rules. |
| **Notification** | Notify relevant events + manage read state. |
| **Reminder** | Prompt profile info when appropriate without unnecessary interruption. |

**Planned scope**, not confirmation features complete. Details/conditions: [`requirements/`](requirements/).

## 5. Out of Scope for Phase 1

- **Complete Admin system** for moderation, account suspension, advanced operations.
- **Online payments**, financial transaction guarantees, real-world delivery.
- Admin Backend in **Java/Spring Boot** or splitting into independent services.
- Expansion features not approved in Phase 1 requirements.

## 6. Solution Direction and Expected Outcome

- Backend architecture: **Modular Monolith**, separated modules + responsibility layers; organize Frontend by feature.
- Prioritize **clear responsibility + reuse** over fewer files; never combine unrelated business logic in one file.
- Expected outcome: core flows **work with real integration, consistent data, appropriate test evidence**. Skeleton/mock ≠ completed feature.

## 7. Source Documents

- [`requirements/FUNCTIONAL_REQUIREMENTS.md`](requirements/FUNCTIONAL_REQUIREMENTS.md) + [`requirements/modules/`](requirements/modules/): requirements + business rules.
- [`TECH_STACK.md`](TECH_STACK.md): technologies, versions, roles.
- [`structures/`](structures/): Root, Backend, Frontend structure.
- [`DEVELOPMENT_WORKFLOW.md`](workflows/DEVELOPMENT_WORKFLOW.md) + [`workflows/`](workflows/): implementation, testing, completion workflow.
- [`DOCUMENTATION_GUIDE.md`](DOCUMENTATION_GUIDE.md): doc rules; [`../AGENTS.md`](../AGENTS.md): mandatory agent rules.

**Update rule:** Edit only when overall goals/users/scope change. Never add API details, directory trees, test instructions, or progress logs.
