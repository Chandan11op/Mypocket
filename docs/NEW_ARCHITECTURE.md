# MyPocket 2.0 — Architecture

Status: design for implementation. The `old/` tree stays untouched. A new MongoDB database is created; data is not migrated.

## 1. System shape

```
Browser (React PWA, Cloudflare Pages)
        |  HTTPS, cookies, CSRF header
        v
Express API /api/v1  (Render, Node.js, TypeScript)
        |  Mongoose, MongoDB transactions
        v
MongoDB Atlas (new database, replica set)

Future Android client
        |  HTTPS, Authorization: Bearer, refresh in body
        v
same API
```

External uptime checks call `/health` and `/health/ready` every 60 seconds. They are not part of the web bundle.

The backend is the authority for authentication, authorization, validation, journals, balances, statements, dashboard aggregates, and the numbers given to the AI model.

## 2. Repository layout

npm workspaces:

```
package.json                 workspaces: apps/web, server, shared
apps/web/                    Vite + React + TypeScript
server/                      Express + TypeScript
shared/                      types, constants, zod contracts used by both
docs/                        this design set
old/                         historical, read-only
```

`new-app/`, `new-website/`, and `new-backend/` are empty placeholders from an earlier sketch. Implementation uses `apps/web` and `server`. Those placeholder directories should not receive the new code.

`server/src` follows the brief: `config`, `constants`, `controllers`, `database`, `middleware`, `models`, `routes`, `schemas`, `services`, `jobs`, `integrations`, `utils`, `types`, `monitoring`, `app.ts`. `server/src/server.ts` (or `server/server.ts`) boots HTTP, connects Mongo, and handles shutdown. Tests live in `server/tests`.

Web source follows the brief: `app`, `components` (`ui`, `layout`, `dashboard`, `transactions`, `ledger`, `charts`, `common`), `features`, `hooks`, `layouts`, `pages`, `services`, `stores`, `types`, `utils`, `styles`.

Shared contracts are TypeScript types plus Zod schemas for request and response bodies that both sides import. The server validates with those schemas. The web uses them with React Hook Form. OpenAPI is generated from the route list so the published spec cannot drift silently; shared Zod remains the compile-time contract.

## 3. Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Web | React, Vite, TypeScript, Tailwind, React Router | Required stack |
| Server state | TanStack Query | Cache, refetch, invalidation after writes |
| Client state | Zustand | Theme and UI chrome only, not balances |
| Forms | React Hook Form + Zod | Shared validators |
| Charts | Recharts | Required |
| Motion | Framer Motion | Short transitions on panels and route content, disabled when the user prefers reduced motion |
| Icons | Lucide | Required |
| HTTP | Typed fetch wrapper | One client, cookie credentials, CSRF header, no token storage |
| API | Express, TypeScript | Required |
| Data | MongoDB Atlas, Mongoose | Required, new database |
| Validation | Zod | Required |
| Passwords | Argon2id | Memory-hard, preferred over bcrypt for new hashes |
| Tokens | JWT access + rotating refresh | Required |
| Headers | Helmet, CORS allowlist, rate limit | Required |
| Logs | pino JSON logs | Structured, no financial payloads at info level |
| Tests | Vitest on the server and web; Playwright for the critical path once the app boots | Replaces ad-hoc scripts |
| Excel | ExcelJS | Replaces `xlsx` |
| Mail | Provider behind `integrations/email` (Resend or SMTP). Interface is swappable | Reset and verification |
| AI | Provider behind `integrations/ai` (Gemini-compatible HTTP). Key only on the server | Same boundary as today |
| PWA | vite-plugin-pwa | Manifest, icons, offline shell |

## 4. Request path

1. Helmet, CORS allowlist (no `*.vercel.app` suffix match), body size limit (1 MB JSON; exports are downloads, not uploads), cookie parser.
2. Request id and structured access log.
3. Rate limit. Health routes are excluded from the API limiter so a monitor cannot lock itself out, with a separate tighter limit of their own.
4. Router `/api/v1/...`.
5. Zod validation. Unknown fields are stripped so mass assignment cannot set `user_id`, `status`, or `is_system_account`.
6. `requireAuth` resolves the user from the access cookie or bearer token, then loads the user. `requireVerified` blocks financial writes when email is unverified.
7. Controller calls a service. Services receive `userId` from the auth context only.
8. Errors pass to one handler. It maps Zod issues to 422, auth failures to 401, ownership misses to 404, conflicts to 409, and unexpected errors to 500 with a generic message. The log keeps the stack. The client does not.

Response envelope:

```json
{
  "success": true,
  "message": "Transaction posted",
  "data": {},
  "meta": { "page": 1, "limit": 20, "total": 42 }
}
```

Errors:

```json
{
  "success": false,
  "message": "Amount must be greater than zero",
  "code": "VALIDATION_ERROR",
  "errors": [{ "path": "amount", "message": "Amount must be greater than zero" }],
  "data": null,
  "meta": null
}
```

## 5. Authentication design

Two client classes, one session model.

**Web.** `POST /api/v1/auth/login` sets `access_token` and `refresh_token` cookies. JSON contains the user profile only. A non-HTTP-only `csrf_token` cookie is set, and mutating requests must echo it in `X-CSRF-Token`. The SPA reads that cookie to send the header; it is not an access credential.

**Device.** Header `X-Client-Type: android` (or `device`) on login and refresh. The response body includes `accessToken` and `refreshToken`. Cookies are not required. CSRF is not required when the access token is a bearer header and no cookie session is used.

Refresh:

- The refresh token has an id (`jti`) and a family id.
- The session row stores the current token hash, family id, expiry, and `revoked_at`.
- On refresh, the presented hash must match the current hash. The row is updated to a new hash. The previous raw token becomes useless.
- If a hash is presented for a family whose current hash is different, or for a revoked session, every session in that family is revoked. That is reuse detection.
- Access JWT claims: `sub` (user id), `sid` (session id), `ver` (token version). Middleware rejects the access token if the session is revoked or the user token version changed (password change, logout-all).

Password reset and email verification tokens are random 32 bytes, stored as SHA-256, single-use, with a TTL index.

Account deletion checks the password, requires confirmation text `DELETE`, revokes sessions, and removes user-owned documents in one transaction, then deletes the user.

## 6. Accounting engine

One write model. A user action becomes a `JournalEntry` with embedded lines. There is no second `transactions` collection that stores amounts independently.

A read model `LedgerQuery` service answers:

- cash surplus and income/expense totals
- account balances and net worth
- general statement with running cash surplus
- account statement with running account balance
- person statement with running person net
- profit and loss, cash flow, balance sheet

Classification:

| Event | Debit | Credit | Cash surplus | Net worth | Person received | Person paid |
| --- | --- | --- | --- | --- | --- | --- |
| Income | Asset | Income | Increases | Increases | Yes, if a person is set | No |
| Expense | Expense | Asset | Decreases | Decreases | No | Yes, if a person is set |
| Transfer | Destination asset or liability | Source asset or liability | Unchanged | Unchanged | No | No |
| Investment | Investment asset | Cash or bank asset | Unchanged | Unchanged | No | No |
| Borrow | Asset | Liability | Unchanged | Unchanged | Yes (cash in from person) | No |
| Repayment | Liability | Asset | Unchanged | Unchanged | No | Yes |
| Lend | Receivable asset | Cash or bank | Unchanged | Unchanged | No | Yes |
| Receivable payment | Cash or bank | Receivable | Unchanged | Unchanged | Yes | No |
| Opening balance (asset) | Asset | Owner equity | Unchanged | Increases assets and equity together | No | No |
| Opening balance (liability) | Owner equity | Liability | Unchanged | Unchanged (asset side not affected; equity falls as liability rises) | No | No |
| Reversal | Swapped lines of the original |  | Undoes the original effect | Undoes the original effect | Undoes the original person effect |  |

Opening-balance net worth: an asset opening increases assets and equity by the same amount, so net worth (assets − liabilities) increases. That is correct. It is not income. The dashboard must not add opening balances into "total income".

Person effects apply only when `person_id` is set. System categorization may suggest an expense account from the description, and the user can override it before post. The suggestion is not silently final if the client sent an explicit account id.

Money is integer paise end to end inside services. HTTP JSON uses decimal strings with two places (`"1500.50"`) so clients do not reintroduce binary floats as the stored form. The server parses those strings to paise and rejects more than two decimal places.

Idempotency: header `Idempotency-Key` on financial POSTs. A unique index on `(user_id, key)` stores the response id. A replay returns the original journal. A key reused with a different body returns 409.

Posted lines are immutable. Edit and delete services create a `REVERSAL` and, for edits, a new entry, with `reverses_entry_id` links, inside `session.withTransaction`.

Chart of accounts is created at registration: owner equity, a default cash wallet, income accounts, and expense accounts matching the old system list. Users can add bank, wallet, investment, receivable, card, and loan accounts. System accounts cannot be deleted. Deleting a user account is refused while any posted line references it; the user archives it instead. That replaces the old hard-delete of journals.

Reconciliation writes `reconciliation_logs` only.

Date ranges: the API accepts `from` and `to` as `YYYY-MM-DD` and interprets them as inclusive calendar dates in the user's timezone (default `Asia/Kolkata`).

Running-balance queries sort by the required key. For large histories the implementation may page with a seek cursor `(date, created_at, _id)` after computing opening balance with an aggregation. Tests use small fixtures and one fixture large enough to prove the opening balance is not dropped when page two is requested.

## 7. AI

`AiContextService` calls the ledger query service and builds a compact JSON summary: totals, this month, last month, top expense accounts, top persons, recent entries (purpose, type, amount, date, person name). It omits user id strings where possible, tokens, and other users' data.

`AiProvider.complete()` has a timeout. Missing credentials throw `AI_NOT_CONFIGURED`. Chat history is append-only per user, capped (last 50 turns returned). The model is not given a function that writes to MongoDB.

## 8. Real-time sync

Launch path: TanStack Query keys per resource (`summary`, `statement`, `ledger`, `accounts`, `reports`). Mutations invalidate those keys. `refetchOnWindowFocus` is on for financial queries. A small "updated" indicator uses `dataUpdatedAt`.

Socket.IO is deferred. Adding it before the ledger is correct would broadcast the wrong numbers faster. If it is added later: authenticate the handshake with the same session, join `user:{id}` only, emit `{ type: 'ledger.changed' }` without balances, and let the client refetch HTTP.

## 9. Web application

Design system in Tailwind theme tokens (color, type scale, spacing, radius, shadow) documented in `apps/web/src/styles` and summarized in this file's companion UI section during phase 11. Components: buttons, inputs, dialogs, tables, cards, skeletons, empty states, toasts.

Desktop: sidebar, top bar, content. Mobile (below 768px): top bar, content, bottom navigation for Dashboard, Transactions, Ledger, Reports, and More (AI, accounts, settings, profile). Tables become stacked rows. Modals become full-screen sheets. Safe-area insets are applied.

PWA: app shell and static assets cached. Navigation fallback is the SPA shell. Runtime caching excludes `/api/` and any response with `Set-Cookie`. Logout clears the query cache. The service worker does not cache HTML of authenticated routes as a way to replay private data.

## 10. Operations

| Endpoint | Auth | Behavior |
| --- | --- | --- |
| `GET /health` | None | `{ status: "ok" }`, no Mongo call |
| `GET /health/ready` | None | `ping` command, 200 or 503, short timeout |
| `GET /health/details` | `Authorization: Bearer <HEALTH_DETAILS_TOKEN>` | uptime, memory, version, last ready timestamp |

The monitor reuses one Mongo connection pool. Readiness uses that pool; it does not open a new client per minute.

Graceful shutdown on SIGTERM: stop accepting, wait for in-flight requests, close Mongoose.

Logs: request id, method, path, status, duration, user id when authenticated. Never log passwords, tokens, cookies, or full journal bodies.

Environment variables are listed in `server/.env.example` and `apps/web/.env.example`. Secrets are not prefixed with `VITE_`.

Deployment checklist (credentials are obtained by the operator, never committed):

| Secret | Where it is created | Where it is set |
| --- | --- | --- |
| `MONGODB_URI` | Atlas database user, least privilege, IP allowlist | Render |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Generated random strings, 32+ bytes | Render |
| `HEALTH_DETAILS_TOKEN` | Generated random string | Render and the monitor if it calls details |
| `COOKIE_DOMAIN`, `CLIENT_URL`, `ALLOWED_ORIGINS` | DNS / Pages URL | Render |
| Mail provider key and from-address | Provider dashboard | Render |
| `AI_PROVIDER_API_KEY`, `AI_MODEL` | AI provider | Render |
| Turnstile secret | Cloudflare Turnstile | Render |
| Turnstile site key | Cloudflare Turnstile | Pages as `VITE_TURNSTILE_SITE_KEY` |
| `VITE_API_BASE_URL` | Render service URL | Pages |

Render health check path: `/health`. Use a plan that does not sleep if the product promise is continuous availability. The free plan can spin down after idle time; a one-minute monitor will then record downtime and may only wake the instance as a side effect of the probe, with cold-start latency. That limitation is documented in `docs/MONITORING.md` when phase 10 is implemented. This design does not claim the health routes guarantee uptime.

Cloudflare Pages: Vite build, SPA fallback to `index.html`, long cache for hashed assets, no cache for `index.html` and the service worker.

Atlas: dedicated database name `mypocket`, backups enabled, indexes created by migrations on boot in a controlled `ensureIndexes` step.

## 11. Decisions recorded so implementation does not reopen them

1. Journal entries with embedded lines are the ledger. A separate `journal_lines` collection is unnecessary because a journal is always read and written as one balanced document.
2. The legacy `transactions` collection is not recreated as an independent store.
3. Web clients do not receive refresh tokens in JSON.
4. Socket.IO waits until after the ledger and the web app are in place, and only ships if a multi-device refresh event is still needed.
5. Integer paise, inclusive timezone calendar dates, reversal instead of mutation.
6. Argon2id for new passwords.
7. No data migration from the old database.
