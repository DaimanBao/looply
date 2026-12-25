# ROOT STRUCTURE — Looply (Academic Phase 1)

## Goal
Define responsibilities of repository root directories; see `BACKEND_STRUCTURE.md` and `FRONTEND_STRUCTURE.md` for details.

```text
looply/
├── AGENTS.md                  # Global AI Agent rules
├── README.md                  # Project intro and run guide
├── .github/                   # CI, issue/PR templates, agent guidance (if used)
├── docs/
│   ├── PROJECT_OVERVIEW.md
│   ├── DOCUMENTATION_GUIDE.md
│   ├── TECH_STACK.md
│   ├── README.md
│   ├── database/                    # Prisma 7 data design and reference SQL
│   ├── requirements/
│   │   ├── README.md
│   │   ├── FUNCTIONAL_REQUIREMENTS.md  # Project-wide progress checklist
│   │   └── modules/                    # Module business requirements
│   ├── structures/                     # README and repository/BE/FE structure rules
│   └── workflows/                      # README, DEVELOPMENT_WORKFLOW, 6 phases
├── backend/                   # Express + TypeScript, Prisma, API, realtime
├── frontend/                  # Angular + TypeScript, UI
├── compose.yaml               # Docker services when needed
├── .gitignore
└── .env.example               # Environment variable template, no secrets
```

## Rules
- Single owner per part: business in `docs/requirements/modules/`, progress in `docs/requirements/FUNCTIONAL_REQUIREMENTS.md`, process in `docs/workflows/`.
- Backend/frontend each keep own config, dependencies, tests, README/guidance; no application logic at root.
- Never commit `.env`, tokens, keys, upload files, build directories, or PostgreSQL data.
- Add directories/tools only for real need; don't expand into Academic Phase 2.
- When feature complete and tests pass, update overall checklist per `docs/workflows/DEVELOPMENT_WORKFLOW.md`.
