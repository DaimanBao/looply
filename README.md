# Looply

### A community-driven marketplace for second-hand goods

Buy, sell, rent, and exchange pre-owned items through one connected platform.

[Overview](#overview) · [Features](#features) · [Architecture](#architecture) · [Technology](#technology-stack) · [Getting Started](#getting-started) · [Development](#development)

</div>

---

## Overview

**Looply** is a web-based marketplace that helps people give pre-owned items a second life. It connects users who want to buy, sell, rent, or exchange goods through listings, user profiles, and real-time conversations.

The product follows a **community-first approach**. Its initial audience includes university communities, students, and young people, with a broader local marketplace as the product evolves.

Looply is developed as a university software engineering project, with an architecture and engineering practices intended to support continued development beyond the initial academic milestone.

### Product goals

- Make it easy to discover and exchange pre-owned goods.
- Give users control over their listings and personal profiles.
- Support direct communication between buyers, sellers, and renters.
- Build trust through clear ownership, authorization, and account controls.
- Keep the product focused and usable without introducing unnecessary complexity.

## Features

Looply is organized around the following product capabilities:

| Area | Description |
| --- | --- |
| **Authentication** | Account registration, sign-in, verification, and session management. |
| **User profiles** | Profile information, avatar management, and user relationships. |
| **Listings** | Create and manage items offered for sale, rent, or exchange. |
| **Media** | Upload and manage listing images and videos. |
| **Chat** | User-to-user conversations with real-time messaging. |
| **Notifications** | Persistent in-app notifications and real-time updates. |
| **Reminders** | Contextual prompts that help users complete useful profile information. |

### Marketplace transactions

Looply supports three listing types:

- **For sale** — items offered for purchase.
- **For rent** — items available for temporary use.
- **For exchange** — items offered in exchange for other goods.

### Listing media limits

The current product constraints are:

- Images: up to **10 MB per image**.
- Videos: up to **100 MB** and **3 minutes** in duration.

The backend is responsible for validating uploads and enforcing ownership and access rules. Client-side validation is not treated as a security boundary.

### Product scope

Looply focuses on the core marketplace experience. Features such as external payment processing and production SMS delivery are not assumed to be available merely because their integration points may be prepared.

The current development priorities are the UI/UX redesign and product refinement. Production SMS provider integration and Google OAuth are intentionally deferred to a later phase.

> **Project status:** Under active development. Feature descriptions explain the product scope; implementation status must be verified against the current source code and tests.

## User Roles

Looply distinguishes between public visitors and authenticated users.

| Capability | Visitor | Authenticated user |
| --- | :---: | :---: |
| Browse public listings | Yes | Yes |
| View public listing details | Yes | Yes |
| Manage own profile | No | Yes |
| Create and manage own listings | No | Yes |
| Follow or block other users | No | Yes |
| Participate in conversations | No | Yes, subject to access rules |
| View personal notifications | No | Yes |

Administrative capabilities are intended for platform enforcement, including handling reports and account restrictions. They are not designed as unrestricted access to browse every user's private activity.

## Technology Stack

| Layer | Technology |
| --- | --- |
| Backend runtime | Node.js 24 |
| Backend framework | Express 5 |
| Backend language | TypeScript |
| Frontend framework | Angular 21 |
| Frontend language | TypeScript |
| Relational database | PostgreSQL 17 |
| ORM and migrations | Prisma 7.10.1 |
| Cache and supporting infrastructure | Redis 7.4 |
| Local infrastructure | Docker Compose |
| Real-time communication | Socket.IO |
| Version control | Git and GitHub |

Exact dependency versions are governed by the repository's package manifests and lockfiles.

## Architecture

Looply uses a **Modular Monolith** architecture. Business capabilities are separated into modules within a single backend application rather than deployed as independently operated microservices.

This approach keeps deployment and local development manageable while preserving clear domain boundaries.

### Backend modules

| Module | Responsibility |
| --- | --- |
| `auth` | Credentials, verification, authentication, and sessions. |
| `user` | User profiles, relationships, and account-related profile data. |
| `listing` | Listing lifecycle, ownership, discovery, and listing rules. |
| `media` | Upload workflows, media metadata, delivery, and cleanup. |
| `chat` | Conversations, messages, and real-time chat behavior. |
| `notification` | Persistent notifications and delivery workflows. |
| `reminder` | Profile-related reminders and their lifecycle. |

### Backend request flow

The backend follows a layered flow where each layer is introduced when it provides a meaningful responsibility:

```text
HTTP Route / Middleware
          |
      Controller
          |
       Service
          |
      Repository
          |
        Prisma
          |
      PostgreSQL
```

Not every feature requires every layer. The architecture favors clear ownership and simple execution paths over mechanical abstraction.

Cross-cutting infrastructure—such as configuration, logging, error handling, database access, and background jobs—is kept separate from business modules where appropriate.

### Frontend organization

The Angular application follows a feature-oriented structure:

- **Core** — application-wide infrastructure such as authentication, guards, interceptors, and layout.
- **Shared** — reusable UI elements and utilities with genuinely shared responsibilities.
- **Features** — pages, components, API clients, models, and state associated with product capabilities.

Feature components own presentation and interaction. API and state logic should remain in appropriate services rather than being duplicated across unrelated components.

### Data and infrastructure

- PostgreSQL is the primary source of truth for relational application data.
- Prisma manages the executable schema, migrations, and database access.
- Redis supports infrastructure needs where required.
- Docker Compose provides the local infrastructure configuration.
- Background work is used for tasks that should not block user-facing request handling.

## Repository Structure

The repository is organized around the application, supporting infrastructure, and project documentation.

```text
looply/
├── backend/
│   ├── prisma/                 # Prisma schema and migrations
│   ├── src/
│   │   ├── modules/            # Business modules
│   │   ├── shared/             # Shared backend infrastructure
│   │   ├── config/             # Application configuration
│   │   └── ...
│   └── tests/                  # Backend tests
├── frontend/
│   ├── src/
│   │   └── app/
│   │       ├── core/           # Application-wide infrastructure
│   │       ├── shared/         # Shared frontend resources
│   │       └── features/       # Feature-oriented UI
│   └── e2e/                    # Browser-level tests
├── docs/                       # Requirements and engineering documentation
├── scripts/                    # Development and maintenance scripts
├── .github/
│   └── workflows/              # CI workflows
├── docker-compose.yml           # Local infrastructure, if present at this path
└── README.md
```

> This is a logical overview, not a guarantee that every optional directory or file exists in every branch. The checked-out repository is the source of truth.

## Getting Started

### Prerequisites

Install the following tools:

- [Git](https://git-scm.com/)
- [Node.js 24](https://nodejs.org/)
- npm compatible with the repository lockfiles
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) with Docker Compose
- A code editor such as [Visual Studio Code](https://code.visualstudio.com/)

Verify your local environment:

```bash
git --version
node --version
npm --version
docker --version
docker compose version
```

### 1. Clone the repository

```bash
git clone <repository-url>
cd looply
```

Replace `<repository-url>` with the repository URL provided to you.

### 2. Install dependencies

Install dependencies in each application directory using its committed lockfile:

```bash
cd backend
npm ci
```

```bash
cd ../frontend
npm ci
```

If a lockfile is absent in the checked-out branch, inspect the project instructions before choosing an installation command.

### 3. Configure environment variables

Inspect the environment templates and configuration documentation before starting the applications.

Create local environment files from the templates that actually exist in the repository, then provide the required local values.

**Never commit real credentials, tokens, private keys, or production environment files.**

### 4. Start local infrastructure

From the directory containing the active Compose configuration:

```bash
docker compose up -d
docker compose ps
```

Check the Compose file for service names, port mappings, health checks, and required environment variables. Do not assume that local ports are identical across development, demo, and deployment environments.

### 5. Prepare the database

Use the Prisma configuration and migration workflow defined by the current backend project.

Before applying migrations, verify that the configured database URL points to the intended local development database.

Typical validation command:

```bash
cd backend
npx prisma validate
```

Use the repository's documented migration and generation scripts where available. Do not run database reset commands against a database whose contents have not been verified as disposable.

### 6. Run the backend

From `backend/`, inspect the available scripts:

```bash
npm run
```

Start the development script declared by `backend/package.json`:

```bash
npm run dev
```

### 7. Run the frontend

From `frontend/`, inspect the available scripts:

```bash
npm run
```

Start the Angular development script declared by `frontend/package.json`.

The terminal output identifies the local development URL. Use the configured development proxy or API configuration to connect the frontend to the backend.

## Configuration

Configuration is environment-specific and must be read from the current source code and environment templates.

Common configuration areas include:

| Area | Purpose |
| --- | --- |
| Database | PostgreSQL connection and Prisma runtime configuration. |
| Redis | Cache, queue, or supporting infrastructure connection. |
| Authentication | Token signing, session, cookie, and verification settings. |
| Frontend | API base URL and environment-specific application settings. |
| Media | Storage provider, upload limits, and delivery configuration. |
| CORS and cookies | Allowed origins and browser credential behavior. |
| Logging | Log level and request correlation settings. |

Do not copy production secrets into local files or source control. Use separate credentials and databases for development, testing, and production.

## Security

Security is enforced at the server boundary. The frontend is not trusted to enforce permissions or protect sensitive operations.

Key security expectations include:

- Validate all untrusted HTTP and socket input.
- Derive the authenticated actor from verified server-side authentication state.
- Enforce resource ownership and authorization in backend operations.
- Hash passwords and refresh tokens using appropriate cryptographic mechanisms.
- Apply verification-code expiration, attempt limits, and rate limits.
- Protect session rotation and revocation behavior.
- Validate uploaded files and enforce size and duration limits.
- Avoid exposing secrets, credentials, tokens, or sensitive personal data in logs.
- Use database constraints and transactions for critical data integrity rules.
- Keep development-only utilities disabled in production.

Security-sensitive changes must include relevant regression tests.

## Testing and Quality Assurance

Testing is part of implementation, not a final optional step.

The project uses tests at different levels according to the behavior being verified:

| Test level | Primary purpose |
| --- | --- |
| Unit tests | Verify isolated business rules and utility behavior. |
| Integration tests | Verify interactions with databases and infrastructure. |
| API tests | Verify HTTP contracts, validation, authorization, and error handling. |
| End-to-end tests | Verify critical user journeys through the application. |

Run the scripts declared in the relevant `package.json` files:

```bash
npm run
```

Use the repository's existing test, build, lint, and type-check scripts. Do not weaken test assertions or quality gates merely to make a change pass.

A change is not considered verified solely because it compiles. Its relevant behavior and regression risks must also be checked.

## Engineering Principles

Looply follows the engineering philosophy:

> **Simple by Default. Explicit by Design. Secure by Necessity. Tested for Confidence. Refactored for Value.**

The project prioritizes:

1. **Pragmatic simplicity** — preserve necessary complexity while removing accidental complexity.
2. **Readable code** — use explicit names, clear control flow, and meaningful boundaries.
3. **Modular ownership** — keep business responsibilities cohesive and dependencies controlled.
4. **Data integrity** — enforce important invariants through application logic and database constraints.
5. **Security and reliability** — treat authentication, authorization, concurrency, and failure handling as core requirements.
6. **Evidence-based testing** — verify behavior with meaningful tests and honest results.
7. **Value-driven refactoring** — refactor when it improves maintainability, correctness, or delivery efficiency.

The detailed standards are maintained in [`docs/ENGINEERING_GUIDELINES.md`](docs/ENGINEERING_GUIDELINES.md), if present in the checked-out branch.

## Documentation

Project documentation is maintained alongside the source code.

Relevant documentation areas include:

- `docs/requirements/` — product and module requirements.
- `docs/architecture/` — architecture and technical decisions, where available.
- `docs/api/` — API contracts and specifications, where available.
- `docs/database/` — database design and migration guidance, where available.
- `docs/` — engineering guidelines, audits, QA reports, and development notes.

When documentation conflicts with executable behavior, verify the current implementation and its tests, then update the documentation through the normal review process.

## Roadmap

The roadmap is intentionally incremental.

### Current focus

- Refine and redesign the user experience.
- Improve visual consistency and responsive behavior.
- Validate critical user journeys after UI changes.
- Continue maintaining backend reliability and code quality.

### Later phase

- Integrate a production SMS provider.
- Add Google OAuth sign-in and account-linking flows.
- Reassess further product capabilities based on user needs and project scope.

Roadmap items are plans, not claims of completed functionality.

## Contributing

Contributions should preserve the project's existing architecture and engineering standards.

Before submitting a change:

1. Understand the relevant requirements and existing implementation.
2. Keep the change focused on its intended scope.
3. Preserve existing user changes and avoid unrelated rewrites.
4. Add or update tests for meaningful behavior changes.
5. Run the relevant checks and review the final diff.
6. Update documentation when behavior, configuration, or architecture changes.

Do not commit secrets, local environment files, generated artifacts that are not intended for source control, or unrelated formatting changes.

## License

No license has been specified in this repository documentation. Unless a license is added to the repository, all rights remain with the copyright holder and reuse or redistribution is not automatically granted.
