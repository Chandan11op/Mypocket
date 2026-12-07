# MyPocket 2.0 — Implementation Roadmap

Source of truth for progress. Update this file at the end of each phase.

`old/` is never modified. No production data is migrated. Do not start a later phase by generating the whole application at once.

## Status

| Phase | Name | State |
| --- | --- | --- |
| 1 | Repository audit and product documentation | Complete (2026-12-07) |
| 2 | Architecture and database design | Complete as documents (2026-12-07). No schema code yet |
| 3 | Backend foundation and MongoDB integration | Not started |
| 4 | Authentication and session management | Not started |
| 5 | Accounting engine and financial data models | Not started |
| 6 | Transactions and counterparty management | Not started |
| 7 | Ledger and financial statements | Not started |
| 8 | Reports and exports | Not started |
| 9 | AI financial assistant | Not started |
| 10 | Health monitoring and operational security | Not started |
| 11 | Frontend design system and responsive application | Not started |
| 12 | API integration and application workflows | Not started |
| 13 | PWA and mobile optimization | Not started |
| 14 | Comprehensive testing and security hardening | Not started |
| 15 | Production deployment and documentation | Not started |

Phase 1 and phase 2 produced:

- `docs/OLD_PROJECT_AUDIT.md`
- `docs/PRODUCT_REQUIREMENTS.md`
- `docs/NEW_ARCHITECTURE.md`
- `docs/DATABASE_DESIGN.md`
- `docs/API_SPECIFICATION.md`
- `docs/IMPLEMENTATION_ROADMAP.md` (this file)

Implementation has not started. The next work is phase 3 only, after this plan is accepted.

## Locked decisions

These come from the architecture document and should not be relitigated during coding:

- New code lives in `apps/web`, `server`, and `shared`. Not in `old/`, and not in the empty `new-*` folders.
- One ledger: `journal_entries` with embedded lines. No parallel `transactions` amount collection.
- Integer paise in the database. Decimal strings in JSON.
- Web sessions are HTTP-only cookies plus CSRF. Device sessions use bearer tokens. Nothing financial or secret goes in `localStorage`.
- Posted journals are reversed, not edited in place and not hard-deleted.
- Cash surplus (income − expense) and net worth (assets − liabilities) are both shown and are labeled differently.
- Socket.IO is not part of phases 3–13 unless a later revision of this file says otherwise. Freshness is TanStack Query invalidation.
- Argon2id, Zod, Vitest, ExcelJS, pino.
- External uptime polling every 60 seconds. Health routes do not claim to defeat Render sleep.

## Phase exit criteria

### Phase 3 — Backend foundation

- Workspaces install from the repository root.
- TypeScript server boots, loads env with a validated schema, refuses to start in production when secrets are missing, and has no hardcoded fallback secrets.
- Mongo connection, ping, and graceful shutdown.
- Error handler, request ids, pino, helmet, CORS allowlist, body limit, 404.
- `GET /health` and `GET /health/ready` with tests. Details route can wait for phase 10 if the token check is stubbed, but the two public routes must exist so later phases can run.
- `.env.example` committed. `.env` gitignored.
- `npm test` in `server` runs Vitest and passes.

### Phase 4 — Authentication

- Register, verify email, login, refresh rotation, reuse detection, logout, logout-all, forgot/reset, sessions list and revoke.
- Web cookie behavior and device bearer behavior covered by tests.
- CSRF on cookie mutations.
- Unverified users cannot post journals (the journal route can return 403 before phase 5 writes exist, via middleware tests).
- Password hashes never appear in responses.

Mail delivery uses the email interface. If credentials are absent, the service returns a controlled error in production and a logged token only in test.

### Phase 5 — Accounting engine

- Models and indexes from `docs/DATABASE_DESIGN.md`.
- Post, reverse, and replace in a MongoDB transaction.
- Idempotency unique index and concurrency test.
- Invariants in `DATABASE_DESIGN.md` section 5 pass under Vitest against MongoDB Memory Server or a dedicated test database. Tests must not use the developer’s personal database.

### Phase 6 — Transactions and persons

- The transaction and person routes in `docs/API_SPECIFICATION.md`.
- Ownership tests: a second user receives 404.
- Duplicate person names rejected case-insensitively.

### Phase 7 — Ledger and statements

- Summary, statement running order, person ledger mapping, account statement.
- Filters do not reset running balance.
- Timezone-inclusive date tests around IST midnight.

### Phase 8 — Reports and exports

- Income statement, cash flow, balance sheet, monthly, annual, person report.
- Excel workbook opens and contains the same totals as the JSON report.
- Transfer and loan fixtures prove net worth and profit behave as specified.

### Phase 9 — AI

- Context built only from phase 7 services.
- History isolation.
- Timeout, rate limit, and missing-key tests with a fake provider.
- No write tools.

### Phase 10 — Monitoring and operational security

- `/health/details` protected.
- `docs/MONITORING.md`: provider setup, 60-second interval, what is measured, Render sleep called out explicitly.
- Audit log writes for the events listed in the database design.
- Rate limits, NoSQL injection tests on search strings, mass-assignment tests.

### Phase 11 — Design system and UI shell

- Tokens, components, desktop shell, mobile bottom navigation.
- Empty, loading, and error components.
- No financial figures hardcoded in screens.
- Checked at 320, 375, 768, 1280, and 1440 CSS pixels.

### Phase 12 — Workflows

- Auth pages, dashboard, quick entry, transaction list and detail, edit/void, persons, ledger, reports, settings, profile, sessions, AI page.
- TanStack Query invalidation after posts.
- Browser pass of the main flows against the local API.

### Phase 13 — PWA

- Manifest, icons, service worker, installability, offline shell.
- Authenticated API responses are not stored in the Cache Storage API.
- Logout clears in-memory query data.

### Phase 14 — Hardening

- The end-to-end list in `docs/PRODUCT_REQUIREMENTS.md` section 13.
- Dependency audit reviewed. Secrets scan clean.
- Fixes applied before the phase is marked complete.

### Phase 15 — Deployment

- Pages build and Render service documented with start command, health path, and env checklist.
- Atlas user, network access, indexes, and backups documented.
- Deployment is marked complete only after the live `/health` and `/health/ready` URLs are observed, and a login plus one posted transaction is verified on the deployed API. Until then the phase stays open.

## Remaining work

Everything in phases 3 through 15.

## Completed this session

- Read `old/` docs, server models and services (including `accountingService`, `doubleEntryService`, `financialSummaryService`), auth, routes, web client, Android API surface, and the shape of the test scripts.
- Wrote the six documents above.
- Did not change `old/` and did not scaffold the new applications.
