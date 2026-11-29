# ADR-006  -  Technology selection and LAN deployment
**Status:** Proposed (24 November 2026). **Decision owner:** Team. **Relates:** ADR-001-003, NFR-01-04, OQ-27.

## Context
One shop, concurrent cashier terminals, centralized transactional persistence, role controls and limited implementation time. D3 mandates architectural boundaries, not a specific stack. User requests React/Tailwind/MUI/Lucide/Framer Motion/Axios, Node/Express and PostgreSQL on LAN.

## Alternatives
- Selected: React + TypeScript + Vite, Tailwind for layout and MUI for components, Lucide, restrained Framer Motion, Axios; Node.js/Express TypeScript, pg and explicit SQL migrations, Zod, csv-parse, session store and password hashing. Vitest, Supertest, Playwright.
- Full-stack Next.js/NestJS/ORM: useful conventions but extra abstraction/learning and architectural refactoring; not necessary for one LAN monolith.
- SQLite: simple deployment but single-writer contention for simultaneous checkout/import and less suitable for this concurrency profile. MongoDB: possible transactions but relational constraints and joins fit POS better with PostgreSQL.
- Separate services/cloud: more deployment and network failure modes, no demonstrated need.

## Proposed decision
Use the selected stack, pin compatible versions in lockfiles after initialization. Use pg pool and explicit opaque UoW adapter with versioned migrations; no cross-module SQL writes. Browser calls relative /api routes; Express serves built client in production. One central host, PostgreSQL loopback only, restricted LAN application port and same-origin session cookies. Use TLS on trusted LAN where possible; plain HTTP only for isolated demonstration with dummy credentials and documented limitation. No direct client DB, cloud dependency, offline synchronization or payment integration. Git recommended, not course mandatory. One design token/theme system; no duplicate component implementations merely to use every library.

## Consequences and verification
SQL is more explicit, requiring disciplined migrations/transaction handling. TypeScript adds compile checks. Central host is a single failure point; back up and restore test data. Verify fresh setup, actual LAN access from a second machine, authorization, concurrency and NFR-01. Record exact commands, host environment and actual results; no claims before tests.
